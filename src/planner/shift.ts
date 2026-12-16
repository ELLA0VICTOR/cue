import type { DateTime } from "luxon";
import { overnightSteps, reminderTime } from "./schedule.ts";
import type { Schedule, ScheduledStep } from "./schedule.ts";

function updateSchedule(plan: Schedule, steps: ScheduledStep[], eatAt: DateTime): Schedule {
  steps.sort((a, b) => a.startsAt.toMillis() - b.startsAt.toMillis());
  return {
    ...plan,
    eatAt,
    steps,
    startsAt: steps.find((step) => step.status !== "skipped")?.startsAt ?? eatAt,
    overnightSteps: overnightSteps(steps, eatAt),
  };
}

export function shiftSchedule(plan: Schedule, minutes = 15): Schedule {
  if (!Number.isSafeInteger(minutes) || minutes <= 0) throw new RangeError("Expected positive whole minutes");
  const delay = { minutes };
  const steps = plan.steps.map((step) => {
    if (step.status !== "pending") return step;
    const startsAt = step.startsAt.plus(delay);
    return { ...step, startsAt, remindAt: reminderTime(startsAt, plan.quietHours) };
  });
  return updateSchedule(plan, steps, plan.eatAt.plus(delay));
}

export function delayDishes(plan: Schedule, dishIds: ReadonlySet<string>, minutes: number): Schedule | null {
  const moved = new Set<string>();
  const steps = plan.steps.map((step) => {
    if (step.status !== "pending" || !dishIds.has(step.dishId)) return step;
    moved.add(step.id);
    const startsAt = step.startsAt.plus({ minutes });
    return { ...step, startsAt, remindAt: reminderTime(startsAt, plan.quietHours) };
  });
  if (!steps.every(({ startsAt }) => startsAt.isValid)) return null;
  const oven = steps.filter((step) => step.ovenC !== undefined && step.status !== "skipped")
    .sort((a, b) => a.startsAt.toMillis() - b.startsAt.toMillis());
  const movesOven = oven.some((step) => moved.has(step.id));
  if (movesOven && oven.some((step, i) => oven.slice(i + 1).some((other) => {
    if (moved.has(step.id) === moved.has(other.id)) return false;
    const change = other.ovenC! - step.ovenC!;
    const gap = other.startsAt.diff(step.startsAt, "minutes").minutes - step.durationMin;
    return change ? gap < Math.ceil(Math.abs(change) * (change > 0 ? 2 : 4) / 10)
      : gap < 0 && (step.dishKey === "roast_turkey" || other.dishKey === "roast_turkey"
        || step.dishKey === "roast_chicken" || other.dishKey === "roast_chicken");
  }))) return null;
  return updateSchedule(movesOven ? { ...plan, oven: undefined } : plan, steps, plan.eatAt);
}

export function skipDish(plan: Schedule, dish: string): Schedule {
  const skippingOven = plan.steps.some((step) => step.status === "pending" && step.ovenC !== undefined
    && (step.dishId === dish || step.dishKey === dish));
  const steps = plan.steps.map((step): ScheduledStep =>
    step.status === "pending" && (step.dishId === dish || step.dishKey === dish)
      ? { ...step, status: "skipped" }
      : step,
  );
  const schedule = updateSchedule(plan, steps, plan.eatAt);
  return skippingOven ? { ...schedule, oven: undefined } : schedule;
}
