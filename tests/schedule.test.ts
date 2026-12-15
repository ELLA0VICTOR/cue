import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { parseMenuFallback, resolveEatTime } from "../src/planner/parseMenu.ts";
import { scheduleMenu } from "../src/planner/schedule.ts";
import type { ScheduledStep } from "../src/planner/schedule.ts";

const zone = "Africa/Lagos";
const date = (input: string) => DateTime.fromISO(input, { zone });
const morning = date("2026-12-25T09:00");
const clock = ({ startsAt }: ScheduledStep) => startsAt.toFormat("HH:mm");

function plan(input: string, now = morning, quietHours = true) {
  const menu = parseMenuFallback(input, now);
  return scheduleMenu(menu, resolveEatTime(menu.eatTime!, now, zone), now, { quietHours });
}

describe("backward scheduling", () => {
  it("gives the expected jollof starts at 19:00 and inserts a non-blocking midpoint check", () => {
    const schedule = plan("jollof, eat at 7");
    expect(schedule.steps.map(clock)).toEqual(["16:55", "17:10", "17:45", "17:50", "18:00", "18:17", "18:35"]);
    const rice = schedule.steps[4]!;
    const check = schedule.steps[5]!;
    expect(check).toMatchObject({ kind: "check", durationMin: 3, dependsOn: [rice.id] });
    expect(schedule.steps.at(-1)?.startsAt.plus({ minutes: 10 }).toFormat("HH:mm")).toBe("18:45");
  });

  it("scales a mixed Nigerian menu, makes dodo last, and keeps dish chains ordered", () => {
    const schedule = plan("jollof for 30, chicken, moi moi, dodo. eat at 7");
    expect(schedule.steps).toHaveLength(19);
    expect(schedule.dishes.map(({ servings }) => servings)).toEqual([30, 30, 30, 30]);
    expect(schedule.steps.filter((step) => step.dishKey === "jollof_rice")
      .map(({ durationMin }) => durationMin)).toEqual([15, 55, 5, 10, 55, 3, 10]);
    expect(schedule.steps.at(-1)).toMatchObject({ dishKey: "dodo", durationMin: 15 });
    expect(schedule.steps.at(-1)?.startsAt.toFormat("HH:mm")).toBe("18:45");
    expect(schedule.warnings).not.toContain("activeCollision");
    for (const step of schedule.steps) {
      for (const dependency of step.dependsOn) {
        expect(schedule.steps.find(({ id }) => id === dependency)?.startsAt.toMillis())
          .toBeLessThanOrEqual(step.startsAt.toMillis());
      }
    }
  });

  it("keeps every dish's cooking chain tight and a single cook's active steps disjoint", () => {
    const schedule = plan("jollof for 30, chicken, moi moi, dodo. eat at 7");
    for (const dish of schedule.dishes) {
      const steps = schedule.steps.filter((step) => step.dishId === dish.id && step.kind !== "check");
      for (const [index, step] of steps.entries()) {
        const next = steps[index + 1];
        if (!next || /\b(?:soak|marinate)\b/i.test(step.text)) continue;
        const gap = next.startsAt.diff(step.startsAt.plus({ minutes: step.durationMin }), "minutes").minutes;
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThanOrEqual(20);
      }
    }
    const jollof = schedule.steps.filter(({ dishKey }) => dishKey === "jollof_rice");
    expect(jollof[3]?.startsAt.diff(jollof[1]!.startsAt.plus({ minutes: jollof[1]!.durationMin }), "minutes").minutes).toBe(5);
    const active = schedule.steps.filter(({ kind }) => kind === "active");
    for (const [index, step] of active.entries()) {
      const next = active[index + 1];
      if (next) expect(next.startsAt.toMillis()).toBeGreaterThanOrEqual(step.startsAt.plus({ minutes: step.durationMin }).toMillis());
    }
  });

  it("uses the stated turkey weight and places periodic checks, the temperature check, and the rest", () => {
    const schedule = plan("turkey 14lb, gravy, eat at 3pm");
    const turkey = schedule.steps.filter(({ dishKey }) => dishKey === "roast_turkey");
    expect(turkey.map(clock)).toEqual(["10:13", "10:58", "11:13", "12:13", "13:13", "14:13", "14:15", "14:20"]);
    expect(turkey.map(({ durationMin }) => durationMin)).toEqual([45, 15, 182, 5, 5, 5, 5, 40]);
    expect(schedule.steps.find(({ dishKey }) => dishKey === "gravy")?.startsAt.toFormat("HH:mm")).toBe("14:45");
    expect(schedule.dishes[0]?.assumedWeight).toBeUndefined();
    expect(plan("roast turkey. Eat at 3 PM").dishes[0]?.assumedWeight).toEqual({ value: 6, unit: "kg" });
  });

  it("moves a too-soon dinner to the earliest five-minute slot with prep time", () => {
    const schedule = plan("jollof, eat at 7", date("2026-12-25T18:01:30"));
    expect(schedule.tooSoon).toBe(true);
    expect(schedule.requestedEatAt.toFormat("HH:mm")).toBe("19:00");
    expect(schedule.eatAt.toFormat("HH:mm")).toBe("20:15");
    expect(schedule.startsAt.toFormat("HH:mm")).toBe("18:10");
  });

  it("lists overnight prep and warns when there is insufficient time for fridge thawing", () => {
    const turkey = plan("nigerian turkey, eat at 7 tomorrow", date("2026-12-24T09:00"));
    expect(turkey.overnightSteps).toHaveLength(1);
    expect(turkey.overnightSteps[0]?.startsAt.toFormat("HH:mm")).toBe("05:45");
    const frozen = plan("frozen roast turkey (6 kg), eat at 7");
    expect(frozen.tooSoon).toBe(true);
    expect(frozen.overnightSteps[0]?.durationMin).toBe(3 * 24 * 60);
    expect(frozen.warnings).toContain("thawTooSoon");
  });

  it("moves quiet-hours reminders to 22:30 local while preserving the cooking times", () => {
    const previousMorning = date("2026-12-24T09:00");
    const schedule = plan("jollof, eat at 8 am tomorrow", previousMorning);
    expect(schedule.steps[0]?.startsAt.toFormat("dd HH:mm")).toBe("25 05:55");
    expect(schedule.steps[0]?.remindAt.toFormat("dd HH:mm")).toBe("24 22:30");
    expect(schedule.steps[1]?.remindAt.toFormat("dd HH:mm")).toBe("25 06:10");
    const unsilenced = plan("jollof, eat at 8 am tomorrow", previousMorning, false);
    expect(unsilenced.steps[0]?.remindAt.toFormat("dd HH:mm")).toBe("25 05:55");
  });

  it("separates concurrent active steps for one cook", () => {
    const schedule = plan("nigerian salad, coleslaw, dodo, eat at 7");
    const active = schedule.steps.filter(({ kind }) => kind === "active");
    for (const [index, step] of active.entries()) {
      const next = active[index + 1];
      if (next) expect(step.startsAt.plus({ minutes: step.durationMin }).toMillis()).toBeLessThanOrEqual(next.startsAt.toMillis());
    }
    expect(schedule.warnings).not.toContain("activeCollision");
  });

  it("warns about competing oven temperatures and holds rice timings above 40 servings", () => {
    expect(plan("roast turkey 14lb, roast potatoes, eat at 7").warnings).toContain("ovenCollision");
    const large = plan("jollof for 60, eat at 7");
    expect(large.warnings).toContain("twoRicePots");
    expect(large.steps.map(clock)).toEqual(plan("jollof for 40, eat at 7").steps.map(clock));
  });
});
