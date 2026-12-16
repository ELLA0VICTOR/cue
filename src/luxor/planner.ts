import { readFile } from "node:fs/promises";
import { decodePlan, planInputSchema } from "./planWire.ts";
import { scheduleMenu } from "../planner/schedule.ts";
import type { ScheduleBuilder } from "../planner/schedule.ts";

export interface LuxorPlanRun {
  sandboxId: string;
  ranAt: string;
  durationMs: number;
}

const timeoutMs = 60_000;
const runnerPath = "cue-planner.mjs";
const inputPath = "cue-plan.json";

export function createLuxorPlanner(apiKey?: string) {
  let lastRun: LuxorPlanRun | null = null;
  let running = false;

  const schedule: ScheduleBuilder = async (menu, eatAt, now, options) => {
    const local = () => scheduleMenu(menu, eatAt, now, options);
    if (!apiKey || running) return local();
    const input = planInputSchema.safeParse({
      menu, eatAt: eatAt.toMillis(), now: now.toMillis(), zone: eatAt.zoneName, quietHours: options.quietHours,
    });
    if (!input.success) return local();
    const request = input.data;

    running = true;
    const started = performance.now();
    const abort = new AbortController();
    const signal = abort.signal;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        console.warn("Luxor planner timed out. Using the local planner.");
        resolve(null);
        abort.abort();
      }, timeoutMs);
    });

    async function runRemote() {
      let stage = "load";
      try {
        const runner = await readFile("dist/luxor-planner.mjs");
        const { LuxorSandbox, isSuccess, stdoutText } = await import("@luxorai/sandbox");
        signal.throwIfAborted();
        const sdk = new LuxorSandbox({ authToken: apiKey, timeoutMs: 12_000, warningHandler: null });
        try {
          // Keep the session handle even if boot or upload fails, so finally can terminate it.
          stage = "create";
          const vm = await sdk.create({
            name: "cue-dinner-plan", waitReady: false, maxDurationMs: timeoutMs,
            cpuCores: 1, memoryMb: 1024, allowInbound: false, allowOutbound: false,
            disableStorageDefaults: true, disableTailnet: true,
          });
          let result;
          try {
            stage = "boot";
            signal.throwIfAborted();
            await vm.waitReady(timeoutMs, signal);
            stage = "upload";
            await vm.writeFile(runnerPath, runner);
            signal.throwIfAborted();
            await vm.writeFile(inputPath, JSON.stringify(request));
            signal.throwIfAborted();
            stage = "run";
            const job = await vm.exec("node", {
              args: [runnerPath, inputPath], timeoutMs, signal, maxOutputBytes: 2_000_000,
            });
            if (!isSuccess(job.status)) throw new Error("Planner command failed");
            result = decodePlan(JSON.parse(stdoutText(job)), request);
          } finally {
            const previousStage = stage;
            stage = "terminate";
            await vm.close();
            stage = previousStage;
          }
          signal.throwIfAborted();
          lastRun = { sandboxId: vm.id, ranAt: new Date().toISOString(), durationMs: Math.round(performance.now() - started) };
          return result;
        } finally {
          sdk.close();
        }
      } catch {
        if (!signal.aborted) console.warn(`Luxor planner failed at ${stage}. Using the local planner.`);
        return null;
      } finally {
        running = false;
      }
    }

    try {
      return await Promise.race([runRemote(), deadline]) ?? local();
    } finally {
      clearTimeout(timer);
    }
  };

  return { schedule, latestRun: () => lastRun };
}
