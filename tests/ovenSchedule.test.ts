import { DateTime } from "luxon";
import { describe, expect, it, vi } from "vitest";
import { MemoryStore } from "../src/db/memory.ts";
import { ovenCopy, planReply } from "../src/engine/copy.ts";
import { createLanguageService } from "../src/engine/language.ts";
import { createEngine } from "../src/engine/router.ts";
import { withOvenPlan } from "../src/planner/ovenSchedule.ts";
import { parseMenuFallback } from "../src/planner/parseMenu.ts";
import { scheduleMenu } from "../src/planner/schedule.ts";

const now = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });
const eatAt = now.set({ hour: 19 });
const menu = parseMenuFallback(ovenCopy.sample, now);
const original = () => scheduleMenu(menu, eatAt, now);

describe("one-oven Cue schedule", () => {
  it("uses the turkey rest window and preserves durations and dish dependencies", () => {
    const base = original();
    const plan = withOvenPlan(base, now);
    expect(plan.eatAt).toEqual(eatAt);
    expect(plan.oven?.unresolved).toEqual([]);
    expect(plan.oven?.ovenTimeline.map(({ from, to, tempC }) => [from, to, tempC])).toEqual([
      [-285, -91, 165], [-88, -58, 180], [-50, 0, 220],
    ]);
    const starts = new Map(base.steps.map(step => [step.id, step]));
    for (const step of plan.steps) {
      expect(step.durationMin).toBe(starts.get(step.id)?.durationMin);
      expect(step.dependsOn).toEqual(starts.get(step.id)?.dependsOn);
      expect(step.remindAt).toEqual(step.startsAt);
    }
    expect(plan.warnings).not.toContain("ovenCollision");
    expect(plan.steps.find(({ dishKey, ovenC }) => dishKey === "baked_mac" && ovenC)?.startsAt.toFormat("HH:mm")).toBe("17:32");
  });

  it("keeps the original times when clashes remain and renders the suggested fix", () => {
    const base = scheduleMenu(parseMenuFallback("roast turkey and roast chicken, eat at 7 PM", now), eatAt, now);
    const plan = withOvenPlan(base, now);
    expect(plan.oven?.unresolved.length).toBeGreaterThan(0);
    expect(plan.steps).toBe(base.steps);
    expect(planReply(plan, "12h")).toContain(ovenCopy.fix["second-oven-or-stovetop"]);
  });

  it("falls back on a throw and skips the optimizer for one oven dish", () => {
    const optimize = vi.fn().mockImplementation(() => { throw new Error("test planner error"); });
    const base = original();
    expect(withOvenPlan(base, now, optimize)).toBe(base);
    expect(optimize).toHaveBeenCalledOnce();
    const single = scheduleMenu(parseMenuFallback("roast potatoes, eat at 7 PM", now), eatAt, now);
    expect(withOvenPlan(single, now, optimize)).toBe(single);
    expect(optimize).toHaveBeenCalledOnce();
  });

  it("applies the oven pass after the injected schedule builder and queues the shifted reminders", async () => {
    const store = new MemoryStore();
    const build = vi.fn(async () => original());
    const engine = createEngine(store, createLanguageService(), build);
    const identity = {
      handleHash: "oven-test", chatId: "oven-test", tz: "Africa/Lagos",
      zoneKnown: true, clock: "12h", service: "iMessage", countryCode: null, isTester: true,
    } as const;
    await engine.receive(identity, ovenCopy.sample, now);
    expect(build).toHaveBeenCalledOnce();
    const reply = store.rows()[0]?.body;
    expect(reply).toContain("At 5:29 PM, set the oven to 180°C");
    expect(reply).toContain("At 6:02 PM, set the oven to 220°C");
    await engine.receive(identity, "OK", now);
    const bake = store.rows().find(row => row.kind === "step" && row.body.includes("assembled mac and cheese"));
    expect(bake?.sendAt.toFormat("HH:mm")).toBe("17:32");
  });
});
