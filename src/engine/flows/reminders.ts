import { randomUUID } from "node:crypto";
import type { DateTime } from "luxon";
import { batchSteps } from "../../planner/batch.ts";
import { copy, formatClock, stepMessage } from "../copy.ts";
import type { Contact, Dinner, Notice, NoticeDraft } from "../model.ts";
import { afterPracticeGap, lastPracticeText, planTime, practiceBatches, usedPracticeTexts, wallTime } from "./practice.ts";

export function notice(
  contact: Contact, plan: Dinner | null, body: string, sendAt: DateTime,
  kind: NoticeDraft["kind"] = "reply", stepIds: string[] = [],
): NoticeDraft {
  return {
    id: randomUUID(), userId: contact.id, planId: plan?.id ?? null,
    chatId: contact.chatId, service: contact.service, kind, body, stepIds, sendAt,
    practice: Boolean(plan?.practice),
  };
}

export function reminders(contact: Contact, plan: Dinner, now: DateTime, existing: Notice[] = []): NoticeDraft[] {
  const practice = plan.practice;
  const used = usedPracticeTexts(existing);
  const currentPlanTime = planTime(plan, now);
  const pending = plan.schedule.steps.filter((step) => step.status === "pending"
    && (!practice || step.startsAt >= currentPlanTime || now.equals(practice.startedAt)));
  const batches = practice ? practiceBatches(pending, 5 - used.length) : batchSteps(pending);
  let previous = practice ? lastPracticeText(existing) : undefined;
  const alreadyAnnounced = existing.filter(({ kind, status }) =>
    kind === "step" && (status === "sent" || status === "sending"),
  ).length;

  const drafts = batches.map((batch, index) => {
    const wall = wallTime(plan, batch.sendAt);
    let sendAt = wall < now ? now : wall;
    if (practice) sendAt = afterPracticeGap(sendAt, previous);
    previous = sendAt;
    let body = stepMessage(batch, contact.clock, practice?.speed);
    if (alreadyAnnounced + index < 2) {
      const passive = batch.steps.filter((step) => step.kind === "passive").length;
      const instruction = passive === 0 ? copy.doneInstruction
        : passive === batch.steps.length ? copy.passiveDoneInstruction : copy.mixedDoneInstruction;
      body += `\n${instruction}`;
    }
    return notice(contact, plan, body, sendAt, "step", batch.steps.map(({ id }) => id));
  });

  const finish = wallTime(plan, plan.schedule.eatAt);
  const deliverAt = finish < now ? now : finish;
  const when = practice ? afterPracticeGap(deliverAt, previous) : deliverAt;
  const time = formatClock(plan.schedule.eatAt, contact.clock);
  const count = plan.schedule.steps.filter((step) => step.status !== "skipped").length;
  const body = practice ? copy.practiceDone : copy.dinnerDone(time, count, false);
  const final = notice(contact, plan, body, when, "complete");
  if (!practice) final.optionalSuffix = copy.dinnerDone(time, count, true).slice(body.length);
  return [...drafts, final];
}
