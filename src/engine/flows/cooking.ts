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

export function markDone(plan: Dinner, contact: Contact, notices: Notice[], now: DateTime, finishedReply?: string): string {
  const last = notices.filter(({ kind, status }) => kind === "step" && status === "sent")
    .sort((a, b) => (b.sentAt ?? b.sendAt).toMillis() - (a.sentAt ?? a.sendAt).toMillis())[0];
  if (!last) return copy.noStep;
  const current = planTime(plan, now);
  let passive: ScheduledStep | undefined;
  let onlyActive = true;
  let changed = false;
  for (const step of plan.schedule.steps) {
    if (!last.stepIds.includes(step.id) || step.status !== "sent") continue;
    if (step.kind === "passive") {
      step.passiveStartedAt ??= current;
      passive ??= step;
    } else {
      step.status = "done";
      changed = true;
      onlyActive &&= step.kind === "active";
    }
  }
  const next = nextStep(plan, now);
  if (passive) {
    const beans = passive.dishKey === "moi_moi" && passive.seq === 1;
    const acknowledgement = beans ? copy.beansSoaking : copy.passiveStarted;
    const following = beans && next?.dishId === passive.dishId && next.seq === 2
      ? copy.afterBeanSoak(formatClock(next.startsAt, contact.clock))
      : !next && finishedReply ? finishedReply : nextReply(plan, contact, now);
    return `${acknowledgement} ${following}`;
  }
  if (!changed) return !next && finishedReply ? finishedReply : nextReply(plan, contact, now);
  if (!next) return finishedReply ?? copy.doneLast(formatClock(plan.schedule.eatAt, contact.clock));
  return onlyActive && next.kind === "active" && next.startsAt > current && dependenciesFinished(next, plan, current)
    ? copy.doneAhead(next.dishLabel, stepPhrase(next))
    : copy.doneNext(formatClock(next.startsAt, contact.clock), next.dishLabel, stepPhrase(next));
}

function dependenciesFinished(next: ScheduledStep, plan: Dinner, current: DateTime): boolean {
  const pending = [...next.dependsOn];
  const visited = new Set<string>();
  while (pending.length) {
    const id = pending.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const step = plan.schedule.steps.find((entry) => entry.id === id);
    if (!step || (step.status !== "sent" && step.status !== "done")) return false;
    if (step.kind === "passive" || step.status === "sent") {
      const end = (step.passiveStartedAt ?? step.startsAt).plus({ minutes: step.durationMin });
      if (end > current) return false;
    }
    pending.push(...step.dependsOn);
  }
  return true;
}

export function findDish(input: string, plan: Dinner, now: DateTime) {
  const query = input.trim().toLowerCase();
  const key = parseMenuFallback(query, now).items[0]?.dishKey;
  return plan.schedule.dishes.find((dish) => dish.label.toLowerCase() === query || dish.key === key);
}
