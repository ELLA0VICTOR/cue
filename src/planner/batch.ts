import type { DateTime } from "luxon";
import type { ScheduledStep } from "./schedule.ts";

export interface StepBatch {
  sendAt: DateTime;
  steps: ScheduledStep[];
}

export function batchSteps(steps: readonly ScheduledStep[], { windowMin = 5 } = {}): StepBatch[] {
  const pending = steps.filter((step) => step.status === "pending")
    .sort((a, b) => a.remindAt.toMillis() - b.remindAt.toMillis() || a.startsAt.toMillis() - b.startsAt.toMillis());
  const batches: StepBatch[] = [];
  let anchor: DateTime | undefined;
  let quiet = false;

  for (const step of pending) {
    if (step.kind === "passive" && step.rideAlong && step.remindAt.toMillis() === step.startsAt.toMillis()) continue;
    const quietStep = step.remindAt.toMillis() !== step.startsAt.toMillis();
    const sameWindow = anchor && quiet === quietStep
      && step.remindAt.diff(anchor, "minutes").minutes <= (quiet ? 0 : windowMin);
    const previous = batches.at(-1);
    if (sameWindow && previous && previous.steps.length < 3) {
      previous.steps.push(step);
    } else {
      let sendAt = step.remindAt;
      if (sameWindow && previous) {
        sendAt = previous.sendAt.plus({ minutes: 2 });
      } else {
        anchor = step.remindAt;
        quiet = quietStep;
      }
      batches.push({ sendAt, steps: [step] });
    }
  }

  for (const step of pending) {
    if (step.kind !== "passive" || !step.rideAlong || step.remindAt.toMillis() !== step.startsAt.toMillis()) continue;
    const batch = batches.find((entry) => entry.steps.some((candidate) =>
      candidate.kind === "active" && candidate.startsAt >= step.startsAt
      && candidate.remindAt.toMillis() === candidate.startsAt.toMillis(),
    ));
    if (batch && batch.steps.length < 3) batch.steps.push(step);
  }

  return batches.sort((a, b) => a.sendAt.toMillis() - b.sendAt.toMillis());
}
