import type { DateTime } from "luxon";
import type { Contact, ContactIdentity, Conversation, ConversationStore, Dinner, Notice, Turn } from "../engine/model.ts";
import { overdueCatchUps } from "../scheduler/loop.ts";
import type { DeliveryContext, DeliveryResult, OutboxStore } from "../scheduler/loop.ts";

export class MemoryStore implements ConversationStore, OutboxStore {
  readonly contacts = new Map<string, Contact>();
  readonly plans = new Map<string, Dinner>();
  readonly outbox = new Map<string, Notice>();
  private total = 0;
  private turns = Promise.resolve();

  fork(): MemoryStore {
    const cloned = new MemoryStore();
    for (const [id, contact] of this.contacts) cloned.contacts.set(id, { ...contact });
    for (const [id, dinner] of this.plans) {
      const steps = dinner.schedule.steps.map((step) => ({ ...step }));
      const overnight = new Set(dinner.schedule.overnightSteps.map((step) => step.id));
      cloned.plans.set(id, { ...dinner, schedule: {
        ...dinner.schedule, steps, overnightSteps: steps.filter((step) => overnight.has(step.id)),
      } });
    }
    for (const [id, notice] of this.outbox) cloned.outbox.set(id, { ...notice });
    cloned.total = this.total;
    return cloned;
  }

  runTurn(identity: ContactIdentity, now: DateTime, decide: (state: Conversation) => Promise<Turn>, _eventId?: string, joinCode?: string): Promise<void> {
    const turn = this.turns.then(() => this.applyTurn(identity, now, decide, joinCode));
    this.turns = turn.catch(() => undefined);
    return turn;
  }

  private async applyTurn(identity: ContactIdentity, now: DateTime, decide: (state: Conversation) => Promise<Turn>, joinCode?: string): Promise<void> {
    const stored = this.contacts.get(identity.handleHash);
    const contact: Contact = stored
      ? { ...stored, chatId: identity.chatId, service: identity.service, isTester: identity.isTester }
      : { ...identity, id: crypto.randomUUID(), state: "NEW", lastSeenAt: now };
    const available = [...this.plans].filter(([, plan]) => plan.status !== "done" && plan.status !== "cancelled");
    const [ownerId, old] = available.find(([id]) => id === contact.id)
      ?? available.find(([, plan]) => plan.helpers?.some(({ userId }) => userId === contact.id))
      ?? available.find(([, plan]) => joinCode && plan.joinCode === joinCode)
      ?? [contact.id, null];
    const owner = ownerId === contact.id ? undefined : [...this.contacts.values()].find(({ id }) => id === ownerId);
    const plan = old
      ? { ...old, schedule: { ...old.schedule, steps: old.schedule.steps.map((step) => ({ ...step })) } }
      : null;
    const notices = this.rows().filter((row) => row.planId !== null && row.planId === plan?.id);
    const helpers = [...this.contacts.values()].filter(({ id }) => plan?.helpers?.some(({ userId }) => userId === id));
    const turn = await decide({ contact, plan, notices, owner, helpers });
    if (!turn.contact) {
      this.contacts.delete(identity.handleHash);
      if (!owner) this.plans.delete(contact.id);
      for (const row of this.rows()) if (row.userId === contact.id) this.outbox.delete(row.id);
    } else {
      this.contacts.set(identity.handleHash, turn.contact);
    }
    for (const row of this.rows()) {
      if (row.status !== "pending" && row.status !== "sending") continue;
      const onPlan = plan && row.planId === plan.id;
      const replaced = onPlan && !owner && turn.plan?.id !== plan.id;
      const cancelled = (!owner && turn.cancel === "all" && (onPlan || row.userId === contact.id))
        || (turn.cancel === "timed" && onPlan && (row.kind !== "reply" || row.helperUpdate));
      if (replaced || cancelled) row.status = "cancelled";
    }
    if (turn.plan) this.plans.set(ownerId, turn.plan);
    for (const row of turn.enqueue) {
      this.outbox.set(row.id, { ...row, status: "pending", attempts: 0, nudged: false });
    }
  }

  rows(): Notice[] {
    return [...this.outbox.values()].sort((a, b) => a.sendAt.toMillis() - b.sendAt.toMillis());
  }

  async claimDue(now: DateTime, limit: number): Promise<Notice[]> {
    for (const row of this.outbox.values()) {
      if (row.status === "sending" && row.claimedAt && row.claimedAt < now.minus({ minutes: 2 })) {
        row.status = "pending";
      }
    }
    const due = this.rows().filter((row) => row.status === "pending" && row.sendAt <= now);
    const initial = due.slice(0, limit);
    const catchUps = new Set(overdueCatchUps(initial, now).flatMap((group) => group.map((row) => row.planId)));
    const chosen = new Set([...initial, ...due.filter((row) => row.kind !== "reply" && catchUps.has(row.planId))]);
    return due.filter((row) => chosen.has(row)).map((row) => {
      row.status = "sending";
      row.claimedAt = now;
      return { ...row };
    });
  }

  async consolidate(anchor: Notice, catchUp: Notice[], body: string): Promise<Notice | null> {
    const kept = this.claimed(anchor);
    if (!kept) return null;
    const stepIds = new Set(kept.stepIds);
    for (const notice of catchUp) {
      if (notice.id === anchor.id) continue;
      const row = this.claimed(notice);
      if (!row) continue;
      for (const id of row.stepIds) stepIds.add(id);
      row.status = "cancelled";
    }
    kept.body = body;
    kept.stepIds = [...stepIds];
    return { ...kept };
  }

  private claimed(notice: Notice, includeCancelled = false): Notice | undefined {
    const row = this.outbox.get(notice.id);
    const owned = row?.status === "sending" || (includeCancelled && row?.status === "cancelled");
    return owned && row?.claimedAt?.toMillis() === notice.claimedAt?.toMillis() ? row : undefined;
  }

  async deliveryContext(notice: Notice, now: DateTime): Promise<DeliveryContext> {
    const contact = [...this.contacts.values()].find(({ id }) => id === notice.userId);
    const sent = this.rows().filter((row) => row.status === "sent");
    const steps = sent.filter((row) => row.planId === notice.planId && row.userId === notice.userId && row.kind === "step");
    return {
      deliverable: Boolean(this.claimed(notice)),
      recent: sent.flatMap((row) => row.chatId === notice.chatId && row.sentAt && row.sentAt > now.minus({ minutes: 1 })
        ? [row.sentAt] : []),
      unansweredSteps: steps.filter(({ sentAt }) => sentAt && contact && sentAt > contact.lastSeenAt).length,
      alreadyNudged: steps.some((row) => row.nudged),
      sendsTotal: this.total,
      lastPracticeAt: sent.filter((row) => row.practice && row.planId === notice.planId)
        .map((row) => row.sentAt!).sort((a, b) => b.toMillis() - a.toMillis())[0],
    };
  }

  async settle(notice: Notice, result: DeliveryResult): Promise<void> {
    const row = this.claimed(notice, result.kind === "sent");
    if (!row) return;
    if (result.kind === "sent") {
      const cancelled = row.status === "cancelled";
      row.status = "sent";
      row.sentAt = result.at;
      row.linqMessageId = result.messageId;
      row.nudged = result.nudged;
      this.total++;
      const plan = [...this.plans.values()].find(({ id }) => id === row.planId);
      if (plan && !cancelled) {
        for (const step of plan.schedule.steps) {
          if (row.stepIds.includes(step.id) && step.status === "pending") step.status = "sent";
        }
        if (row.kind === "complete" && plan.status !== "cancelled") {
          plan.status = "done";
          const contact = [...this.contacts.values()].find(({ id }) => id === row.userId);
          if (contact) contact.state = "DONE";
        } else if (plan.status === "confirmed") plan.status = "cooking";
      }
      if (!row.userId) this.outbox.delete(row.id);
    } else {
      row.status = result.kind === "retry" ? "pending" : "failed";
      row.attempts = result.attempts;
      row.lastError = result.error;
      if (result.kind === "retry") row.sendAt = result.at;
      else if (!row.userId) this.outbox.delete(row.id);
    }
  }
}
