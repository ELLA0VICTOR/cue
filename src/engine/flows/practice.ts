import type { DateTime } from "luxon";
import { batchSteps } from "../../planner/batch.ts";
import type { StepBatch } from "../../planner/batch.ts";
import type { Schedule, ScheduledStep } from "../../planner/schedule.ts";
import type { Dinner, Notice } from "../model.ts";

export function practiceClock(plan: Schedule, now: DateTime): NonNullable<Dinner["practice"]> {
  const planMinutes = plan.eatAt.diff(plan.startsAt, "minutes").minutes;
  return { speed: Math.max(1, Math.ceil(planMinutes / 8)), startedAt: now, planOrigin: plan.startsAt };
}

export function planTime(plan: Dinner, now: DateTime): DateTime {
  if (!plan.practice) return now.setZone(plan.schedule.eatAt.zone);
  const { startedAt, planOrigin, speed } = plan.practice;
  return planOrigin.plus((now.toMillis() - startedAt.toMillis()) * speed);
}

export function wallTime(plan: Dinner, time: DateTime): DateTime {
  if (!plan.practice) return time;
  const { startedAt, planOrigin, speed } = plan.practice;
  return startedAt.plus((time.toMillis() - planOrigin.toMillis()) / speed);
}

export function afterPracticeGap(time: DateTime, previous?: DateTime): DateTime {
  const earliest = previous?.plus({ seconds: 20 });
  return earliest && earliest > time ? earliest : time;
}

export function usedPracticeTexts(notices: Notice[]): Notice[] {
  return notices.filter(({ status, kind }) =>
    status === "sent" || status === "sending" || (kind === "reply" && status === "pending"),
  );
}

export function lastPracticeText(notices: Notice[]): DateTime | undefined {
  return usedPracticeTexts(notices).map((notice) => notice.sentAt ?? notice.claimedAt ?? notice.sendAt)
    .sort((a, b) => b.toMillis() - a.toMillis())[0];
}

export function practiceBatches(pending: ScheduledStep[], slots: number): StepBatch[] {
  if (slots <= 0 || !pending.length) return [];
  const batches = batchSteps(pending, { windowMin: 20 });
  if (batches.length <= slots) return batches;

  const eligible = batches.flatMap(({ steps }) => steps)
    .sort((a, b) => a.startsAt.toMillis() - b.startsAt.toMillis());
  const capacity = slots * 3;
  // A practice run samples the timeline if there are more actions than can fit in six texts.
  const secondary = eligible.filter((step) => step.kind === "check" || step.rideAlong || step.practiceSecondary);
  const omitted = new Set(secondary.slice(0, Math.max(0, eligible.length - capacity)));
  const primary = eligible.filter((step) => !omitted.has(step));
  const selected = primary.length <= capacity ? primary : Array.from({ length: capacity }, (_, index) =>
    primary[Math.round(index * (primary.length - 1) / (capacity - 1))]!,
  );
  return Array.from({ length: Math.min(slots, selected.length) }, (_, index) => {
    const start = Math.floor(index * selected.length / slots);
    const end = Math.floor((index + 1) * selected.length / slots);
    const steps = selected.slice(start, Math.max(start + 1, end));
    return { sendAt: steps[0]!.startsAt, steps };
  });
}
