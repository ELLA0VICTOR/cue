import type { DateTime } from "luxon";
import type { ScheduledStep } from "./schedule.ts";

export interface StepBatch {
  sendAt: DateTime;
  steps: ScheduledStep[];
}

function isQuietReminder(step: ScheduledStep): boolean {
  return step.remindAt.toMillis() !== step.startsAt.toMillis();
}

export function groupConsecutiveSteps(steps: readonly ScheduledStep[]): ScheduledStep[][] {
  const groups: ScheduledStep[][] = [];
  for (const step of steps) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    if (group && previous && group.length < 3
      && previous.dishId === step.dishId && previous.seq + 1 === step.seq
      && previous.kind === "active" && step.kind === "active"
      && previous.durationMin <= 20 && step.durationMin <= 20
      && previous.startsAt.plus({ minutes: previous.durationMin }).toMillis() === step.startsAt.toMillis()
      && !isQuietReminder(previous) && !isQuietReminder(step)) {
      group.push(step);
    } else {
      groups.push([step]);
    }
  }
  return groups;
}

export function batchSteps(steps: readonly ScheduledStep[], { windowMin = 5 } = {}): StepBatch[] {
  const pending = steps.filter((step) => step.status === "pending")
    .sort((a, b) => a.remindAt.toMillis() - b.remindAt.toMillis() || a.startsAt.toMillis() - b.startsAt.toMillis());
  const batches: StepBatch[] = [];
  const dishes = new Map<string, ScheduledStep[]>();
  const rideAlong: ScheduledStep[] = [];
  for (const step of pending) {
    if (step.kind === "passive" && step.rideAlong && !isQuietReminder(step)) {
      rideAlong.push(step);
      continue;
    }
    const dish = dishes.get(step.dishId) ?? [];
    dish.push(step);
    dishes.set(step.dishId, dish);
  }
  const groups = [...dishes.values()].flatMap(groupConsecutiveSteps)
    .sort(([a], [b]) => a!.remindAt.toMillis() - b!.remindAt.toMillis());
  let anchor: DateTime | undefined;
  let quiet = false;

  for (const group of groups) {
    const step = group[0]!;
    const quietStep = isQuietReminder(step);
    const sameWindow = anchor && quiet === quietStep
      && step.remindAt.diff(anchor, "minutes").minutes <= (quiet ? 0 : windowMin);
    const previous = batches.at(-1);
    if (sameWindow && previous && previous.steps.length + group.length <= 3) {
      previous.steps.push(...group);
    } else {
      let sendAt = step.remindAt;
      if (sameWindow && previous) {
        sendAt = previous.sendAt.plus({ minutes: 2 });
      } else {
        anchor = step.remindAt;
        quiet = quietStep;
      }
      batches.push({ sendAt, steps: group });
    }
  }

  for (const step of rideAlong) {
    const batch = batches.find((entry) => entry.steps.some((candidate) =>
      candidate.kind === "active" && candidate.startsAt >= step.startsAt
      && !isQuietReminder(candidate),
    ));
    if (batch && batch.steps.length < 3) batch.steps.push(step);
  }

  return batches.sort((a, b) => a.sendAt.toMillis() - b.sendAt.toMillis());
}
