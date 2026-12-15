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

export function skipDish(plan: Schedule, dish: string): Schedule {
  const steps = plan.steps.map((step): ScheduledStep =>
    step.status === "pending" && (step.dishId === dish || step.dishKey === dish)
      ? { ...step, status: "skipped" }
      : step,
  );
  return updateSchedule(plan, steps, plan.eatAt);
}
