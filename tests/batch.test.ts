import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { batchSteps } from "../src/planner/batch.ts";
import { parseMenuFallback } from "../src/planner/parseMenu.ts";
import { reminderTime, scheduleMenu } from "../src/planner/schedule.ts";
import type { ScheduledStep } from "../src/planner/schedule.ts";

const zone = "Africa/Lagos";
const noon = DateTime.fromISO("2026-12-25T12:00", { zone });

function step(id: string, startsAt: DateTime, options: Partial<ScheduledStep> = {}): ScheduledStep {
  return {
    id, startsAt, remindAt: startsAt, dishId: "dish-1", dishKey: "jollof_rice", dishLabel: "Jollof rice",
    seq: 1, text: id, durationMin: 5, kind: "active", status: "pending", dependsOn: [],
    rideAlong: false, batchCount: 1, ...options,
  };
}

describe("batching", () => {
  it("combines steps within five minutes inclusive and separates the next window", () => {
    const batches = batchSteps([0, 5, 6].map((minutes) => step(String(minutes), noon.plus({ minutes }))));
    expect(batches.map(({ steps }) => steps.map(({ id }) => id))).toEqual([["0", "5"], ["6"]]);
  });

  it("caps a text at three steps and staggers the overflow by two minutes", () => {
    const batches = batchSteps([0, 1, 2, 3, 4, 5, 5].map((minutes, index) =>
      step(String(index), noon.plus({ minutes })),
    ));
    expect(batches.map(({ steps }) => steps.length)).toEqual([3, 3, 1]);
    expect(batches.map(({ sendAt }) => sendAt.toFormat("HH:mm"))).toEqual(["12:00", "12:02", "12:04"]);
  });

  it("carries a passive follow-up with the next active step and avoids a standalone reminder", () => {
    const keepCooking = step("rest", noon, { kind: "passive", rideAlong: true });
    const chop = step("prep", noon.plus({ minutes: 15 }));
    expect(batchSteps([keepCooking])).toEqual([]);
    expect(batchSteps([keepCooking, chop])[0]?.steps).toEqual([chop, keepCooking]);
  });

  it("puts quiet-hours steps in the same evening reminder while keeping their original times", () => {
    const starts = [noon.set({ hour: 1 }), noon.set({ hour: 4 })];
    const quiet = starts.map((time, index) => step(String(index), time, { remindAt: reminderTime(time, true) }));
    const batches = batchSteps(quiet);
    expect(batches).toHaveLength(1);
    expect(batches[0]?.sendAt.toFormat("dd HH:mm")).toBe("24 22:30");
    expect(batches[0]?.steps.map(({ startsAt }) => startsAt.toFormat("HH:mm"))).toEqual(["01:00", "04:00"]);
  });

  it("combines contiguous short steps, preserves all cooking work, and sends at most 12 batches for the Lagos menu", () => {
    const now = noon.set({ hour: 9 });
    const menu = parseMenuFallback("jollof for 30, chicken, moi moi, dodo. eat at 7", now);
    const schedule = scheduleMenu(menu, noon.set({ hour: 19 }), now);
    const batches = batchSteps(schedule.steps);
    expect(batches.length).toBeLessThanOrEqual(12);
    expect(batches.flatMap((batch) => batch.steps.map(({ id }) => id)).sort())
      .toEqual(schedule.steps.map(({ id }) => id).sort());
    expect(batches.every(({ steps }) => steps.length <= 3)).toBe(true);
    const moiMoi = batches.find(({ steps }) => steps[0]?.dishKey === "moi_moi" && steps[0].seq === 3);
    expect(moiMoi?.steps.map(({ seq }) => seq)).toEqual([3, 4, 5]);
    expect(moiMoi?.sendAt.toMillis()).toBe(moiMoi?.steps[0]?.startsAt.toMillis());
  });
});
