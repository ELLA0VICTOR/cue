import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { batchSteps } from "../src/planner/batch.ts";
import { parseMenuFallback } from "../src/planner/parseMenu.ts";
import { scheduleMenu } from "../src/planner/schedule.ts";
import type { StepStatus } from "../src/planner/schedule.ts";
import { shiftSchedule, skipDish } from "../src/planner/shift.ts";

function partiallyCookedPlan() {
  const now = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });
  const eatAt = now.set({ hour: 19 });
  const plan = scheduleMenu(parseMenuFallback("jollof and dodo, eat at 7", now), eatAt, now);
  const states: StepStatus[] = ["done", "sent", "skipped"];
  return {
    ...plan,
    steps: plan.steps.map((step, index) => ({ ...step, status: states[index] ?? step.status })),
  };
}

describe("plan updates", () => {
  it("late 20 shifts pending steps and eat time while leaving sent, done, and skipped steps untouched", () => {
    const plan = partiallyCookedPlan();
    const updated = shiftSchedule(plan, 20);
    expect(updated.eatAt.toFormat("HH:mm")).toBe("19:20");
    for (const step of plan.steps) {
      const after = updated.steps.find(({ id }) => id === step.id);
      if (step.status === "pending") {
        expect(after?.startsAt.diff(step.startsAt, "minutes").minutes).toBe(20);
      } else {
        expect(after).toBe(step);
      }
    }
    expect(plan.eatAt.toFormat("HH:mm")).toBe("19:00");
    expect(shiftSchedule(plan).eatAt.toFormat("HH:mm")).toBe("19:15");
  });

  it("skip marks only the named dish's pending steps skipped and removes them from reminder batches", () => {
    const plan = partiallyCookedPlan();
    const updated = skipDish(plan, "jollof_rice");
    expect(updated.steps.filter(({ dishKey }) => dishKey === "jollof_rice").map(({ status }) => status))
      .toEqual(["done", "sent", "skipped", "skipped", "skipped", "skipped", "skipped"]);
    expect(updated.steps.filter(({ dishKey }) => dishKey === "dodo")).toEqual(
      plan.steps.filter(({ dishKey }) => dishKey === "dodo"),
    );
    expect(batchSteps(updated.steps).flatMap(({ steps }) => steps.map(({ dishKey }) => dishKey)))
      .toEqual(["dodo", "dodo"]);
    expect(updated.eatAt).toBe(plan.eatAt);
  });
});
