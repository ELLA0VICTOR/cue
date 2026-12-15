import type { DateTime } from "luxon";
import { parseMenuFallback } from "../../planner/parseMenu.ts";
import type { ScheduledStep } from "../../planner/schedule.ts";
import { copy, formatClock, remainingPlan, stepPhrase } from "../copy.ts";
import type { Contact, Dinner, Notice } from "../model.ts";
import { planTime } from "./practice.ts";

export function nextStep(plan: Dinner, now: DateTime): ScheduledStep | undefined {
  const pending = plan.schedule.steps.filter(({ status }) => status === "pending");
  return plan.practice ? pending.find(({ startsAt }) => startsAt >= planTime(plan, now)) : pending[0];
}

export function nextReply(plan: Dinner, contact: Contact, now: DateTime): string {
  const next = nextStep(plan, now);
  return next ? copy.next(formatClock(next.startsAt, contact.clock), next.dishLabel, stepPhrase(next))
    : copy.nextEat(formatClock(plan.schedule.eatAt, contact.clock));
}

export function remainingReply(plan: Dinner, contact: Contact, now: DateTime): string {
  const pending = plan.schedule.steps.filter((step) => step.status === "pending"
    && (!plan.practice || step.startsAt >= planTime(plan, now)));
  return remainingPlan(pending, contact.clock) || nextReply(plan, contact, now);
}

export function markDone(plan: Dinner, contact: Contact, notices: Notice[], now: DateTime): string {
  const last = notices.filter(({ kind, status }) => kind === "step" && status === "sent")
    .sort((a, b) => (b.sentAt ?? b.sendAt).toMillis() - (a.sentAt ?? a.sendAt).toMillis())[0];
  if (!last) return copy.noStep;
  let changed = false;
  for (const step of plan.schedule.steps) {
    if (last.stepIds.includes(step.id) && step.status === "sent") {
      step.status = "done";
      changed = true;
    }
  }
  if (!changed) return nextReply(plan, contact, now);
  const next = nextStep(plan, now);
  if (!next) return copy.doneLast(formatClock(plan.schedule.eatAt, contact.clock));
  const current = planTime(plan, now);
  const dependenciesDone = next.dependsOn.every((id) => plan.schedule.steps.some((step) =>
    step.id === id && (step.status === "done" || (step.status === "sent"
      && step.startsAt.plus({ minutes: step.durationMin }) <= current)),
  ));
  return next.startsAt > current && dependenciesDone
    ? copy.doneAhead(next.dishLabel, stepPhrase(next))
    : copy.doneNext(formatClock(next.startsAt, contact.clock), next.dishLabel, stepPhrase(next));
}

export function findDish(input: string, plan: Dinner, now: DateTime) {
  const query = input.trim().toLowerCase();
  const key = parseMenuFallback(query, now).items[0]?.dishKey;
  return plan.schedule.dishes.find((dish) => dish.label.toLowerCase() === query || dish.key === key);
}
