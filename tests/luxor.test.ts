import { DateTime } from "luxon";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore } from "../src/db/memory.ts";
import { contactIdentity } from "../src/engine/contacts.ts";
import { createLanguageService } from "../src/engine/language.ts";
import { createEngine } from "../src/engine/router.ts";
import { encodePlan, planInputSchema } from "../src/luxor/planWire.ts";
import { createLuxorPlanner } from "../src/luxor/planner.ts";
import { parseMenuFallback } from "../src/planner/parseMenu.ts";
import { scheduleMenu } from "../src/planner/schedule.ts";

const mocked = vi.hoisted(() => ({ create: vi.fn(), close: vi.fn(), read: vi.fn() }));
vi.mock("node:fs/promises", () => ({ readFile: mocked.read }));
vi.mock("@luxorai/sandbox", () => ({
  LuxorSandbox: class { create = mocked.create; close = mocked.close; },
  isSuccess: (status: string) => status === "SUCCEEDED",
  stdoutText: (job: { stdout: string }) => job.stdout,
}));

const now = DateTime.fromISO("2026-12-25T09:00:00", { zone: "Africa/Lagos" });
const text = "jollof for 30, chicken, moi moi, dodo. eat at 7";
const menu = parseMenuFallback(text, now);
const eatAt = now.set({ hour: 19 });
const options = { quietHours: true };
const local = (at = eatAt) => scheduleMenu(menu, at, now, options);
const vm = {
  id: "sandbox-example",
  waitReady: vi.fn(),
  writeFile: vi.fn<(path: string, data: string | Buffer) => Promise<void>>(),
  exec: vi.fn(),
  close: vi.fn(),
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mocked.read.mockResolvedValue(Buffer.from("planner bundle"));
  mocked.create.mockResolvedValue(vm);
  vm.exec.mockImplementation(async () => {
    const request = planInputSchema.parse(JSON.parse(String(vm.writeFile.mock.calls[1]?.[1])));
    const plan = scheduleMenu(request.menu, DateTime.fromMillis(request.eatAt, { zone: request.zone }),
      DateTime.fromMillis(request.now), { quietHours: request.quietHours });
    return { status: "SUCCEEDED", stdout: JSON.stringify(encodePlan(plan)) };
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Luxor dinner planner", () => {
  it("uploads only the bundle and planner inputs, uses its schedule, and terminates the session", async () => {
    const planner = createLuxorPlanner("test-only-key");
    const returned = await planner.schedule(menu, eatAt, now, options);
    expect(encodePlan(returned)).toEqual(encodePlan(local()));
    expect(returned.eatAt.zoneName).toBe("Africa/Lagos");
    expect(mocked.create).toHaveBeenCalledWith(expect.objectContaining({
      waitReady: false, maxDurationMs: 60_000, allowInbound: false, allowOutbound: false,
    }));
    const payload = JSON.parse(String(vm.writeFile.mock.calls[1]?.[1]));
    expect(payload).toEqual({ menu, eatAt: eatAt.toMillis(), now: now.toMillis(), zone: "Africa/Lagos", ...options });
    expect(vm.exec).toHaveBeenCalledWith("node", expect.objectContaining({
      args: ["cue-planner.mjs", "cue-plan.json"],
    }));
    expect(vm.close).toHaveBeenCalledTimes(1);
    expect(mocked.close).toHaveBeenCalledTimes(1);
    expect(planner.latestRun()).toMatchObject({ sandboxId: vm.id, durationMs: expect.any(Number) });
  });

  it("replies through the normal engine and outbox with no provider name", async () => {
    const store = new MemoryStore();
    const { schedule } = createLuxorPlanner("test-only-key");
    const engine = createEngine(store, createLanguageService(), schedule);
    const identity = contactIdentity({
      handle: "test", chatId: "test-chat", service: "iMessage", salt: "test", testerHashes: [],
      defaultTz: "Africa/Lagos", zoneOverride: "Africa/Lagos",
    });
    await engine.receive(identity, text, now);
    expect(vm.exec).toHaveBeenCalledOnce();
    const replies = store.rows().map(({ body }) => body).join("\n");
    expect(replies).toContain("Here's your plan for 19:00");
    expect(replies).not.toMatch(/luxor|sandbox/i);
  });

  it("uses the local planner without a configured key", async () => {
    const planner = createLuxorPlanner();
    expect(encodePlan(await planner.schedule(menu, eatAt, now, options))).toEqual(encodePlan(local()));
    expect(mocked.read).not.toHaveBeenCalled();
    expect(mocked.create).not.toHaveBeenCalled();
  });

  it.each(["boot", "upload", "command", "invalid result", "cleanup"])("falls back and attempts cleanup on %s failure", async (stage) => {
    if (stage === "boot") vm.waitReady.mockRejectedValueOnce(new Error(stage));
    if (stage === "upload") vm.writeFile.mockRejectedValueOnce(new Error(stage));
    if (stage === "command") vm.exec.mockResolvedValueOnce({ status: "FAILED", stdout: "" });
    if (stage === "invalid result") vm.exec.mockResolvedValueOnce({ status: "SUCCEEDED", stdout: "{}" });
    if (stage === "cleanup") vm.close.mockRejectedValueOnce(new Error(stage));
    const planner = createLuxorPlanner("test-only-key");
    expect(encodePlan(await planner.schedule(menu, eatAt, now, options))).toEqual(encodePlan(local()));
    expect(vm.close).toHaveBeenCalledOnce();
    expect(planner.latestRun()).toBeNull();
  });

  it("returns the local plan at 60 seconds and terminates a VM that arrives after the deadline", async () => {
    vi.useFakeTimers();
    let release!: (session: typeof vm) => void;
    mocked.create.mockReturnValueOnce(new Promise<typeof vm>((resolve) => { release = resolve; }));
    const planner = createLuxorPlanner("test-only-key");
    const scheduled = planner.schedule(menu, eatAt, now, options);
    await vi.waitFor(() => expect(mocked.create).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(encodePlan(await scheduled)).toEqual(encodePlan(local()));
    release(vm);
    await vi.waitFor(() => expect(vm.close).toHaveBeenCalledOnce());
    expect(vm.exec).not.toHaveBeenCalled();
    expect(planner.latestRun()).toBeNull();
  });
});
