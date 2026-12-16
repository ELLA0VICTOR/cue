import { DateTime } from "luxon";
import type { ScheduledDish } from "../../planner/schedule.ts";
import { delayDishes } from "../../planner/shift.ts";
import { copy, formatClock, helperCopy, stepPhrase } from "../copy.ts";
import type { Intent } from "../intents.ts";
import type { Contact, Conversation, Dinner, Notice, NoticeDraft, Turn } from "../model.ts";
import { findDish, markDone, nextReply, nextStep, remainingReply } from "./cooking.ts";
import { notice, reminders } from "./reminders.ts";

const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const active = new Set(["confirmed", "cooking"]);

function inviteCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => alphabet[byte % alphabet.length]).join("");
}

function inviteValid(plan: Dinner, now: DateTime): boolean {
  return Boolean(plan.joinCode && plan.joinExpiresAt
    && now < DateTime.fromISO(plan.joinExpiresAt) && now < plan.schedule.eatAt);
}

export function cookView(plan: Dinner, helperId?: string): Dinner {
  if (!plan.helpers?.length) return plan;
  const dishes = plan.schedule.dishes.filter(({ assigneeUserId }) => assigneeUserId === helperId);
  const ids = new Set(dishes.map(({ id }) => id));
  return { ...plan, schedule: { ...plan.schedule, dishes, steps: plan.schedule.steps.filter(({ dishId }) => ids.has(dishId)) } };
}

function latestFinish(plan: Dinner): DateTime {
  return plan.schedule.steps.reduce((latest, step) => {
    const end = step.startsAt.plus({ minutes: step.durationMin });
    return step.status !== "skipped" && end > latest ? end : latest;
  }, plan.schedule.eatAt);
}

export function hostCookView(plan: Dinner): Dinner {
  if (!plan.helpers) return plan;
  const view = cookView(plan);
  return { ...view, schedule: { ...view.schedule, eatAt: latestFinish(plan) } };
}

function ownedReminders(plan: Dinner, helperId?: string): Dinner {
  const view = cookView(plan, helperId);
  const { steps } = view.schedule;
  const resolved = steps.map((step) => {
    if (!step.conflict) return step;
    const overlaps = steps.some((other) => other.dishId !== step.dishId && other.kind !== "passive"
      && other.status !== "skipped" && other.startsAt < step.startsAt.plus({ minutes: step.durationMin })
      && step.startsAt < other.startsAt.plus({ minutes: other.durationMin }));
    return overlaps ? step : { ...step, conflict: false };
  });
  return { ...view, schedule: { ...view.schedule, steps: resolved } };
}

export function dinnerReminders(host: Contact, plan: Dinner, now: DateTime, existing: Notice[] = [], helpers: Contact[] = []) {
  if (!plan.helpers) return reminders(host, plan, now, existing);
  const forRecipient = (id: string) => existing.filter(({ userId }) => userId === id);
  const total = plan.schedule.steps.filter(({ status }) => status !== "skipped").length;
  const hostNotices = reminders(host, ownedReminders(plan), now, forRecipient(host.id), latestFinish(plan), total);
  const byStep = new Map(plan.schedule.steps.map((step) => [step.id, step]));
  const byHelper = new Map(plan.helpers.map((helper) => [helper.userId, helper]));
  for (const helper of helpers) {
    const member = byHelper.get(helper.id);
    if (!member) continue;
    const view = ownedReminders(plan, helper.id);
    const drafts = reminders({ ...helper, clock: host.clock }, view, now, forRecipient(helper.id), null);
    for (const draft of drafts) {
      if (plan.helperUpdates && member.name) {
        const dishes = [...new Set(draft.stepIds.flatMap((id) => byStep.get(id)?.dishLabel ?? []))].join(", ");
        if (dishes) hostNotices.push({
          ...notice(host, plan, helperCopy.stepUpdate(member.name, dishes), draft.sendAt), helperUpdate: true,
        });
      }
      hostNotices.push(draft);
    }
  }
  return hostNotices;
}

function dishNames(dishes: readonly ScheduledDish[]): string {
  return dishes.map(({ label }) => label).join(", ");
}

function openDishes(plan: Dinner): ScheduledDish[] {
  const pending = new Set(plan.schedule.steps.filter(({ status }) => status === "pending").map(({ dishId }) => dishId));
  return plan.schedule.dishes.filter(({ id, assigneeUserId }) => !assigneeUserId && pending.has(id)).sort((a, b) => {
    const first = (dish: ScheduledDish) => plan.schedule.steps.findIndex(({ dishId, status }) => dishId === dish.id && status === "pending");
    return first(a) - first(b);
  });
}

function choices(dishes: ScheduledDish[]): string {
  return dishes.length ? helperCopy.choose(dishes.map(({ label }, index) => (index + 1) + " " + label).join(", ")) : helperCopy.noDish;
}

function selectDishes(text: string, available: ScheduledDish[], offered: string[], plan: Dinner, now: DateTime): ScheduledDish[] {
  if (/^(?:any|next)$/i.test(text)) return available.slice(0, 1);
  if (/^\d+(?:[\s,]+\d+)*$/.test(text)) {
    const selected = [...new Set(text.split(/[\s,]+/).map(Number))]
      .map((index) => available.find(({ id }) => id === offered[index - 1]));
    return selected.every((dish) => dish !== undefined) ? selected : [];
  }
  const named = findDish(text, plan, now);
  return named && available.includes(named) ? [named] : [];
}

export function keepHelpers(old: Dinner, plan: Dinner): Dinner {
  const byKey = new Map(old.schedule.dishes.map(({ key, assigneeUserId }) => [key, assigneeUserId]));
  return {
    ...plan, joinCode: old.joinCode, joinExpiresAt: old.joinExpiresAt, helperUpdates: old.helperUpdates,
    helpers: old.helpers?.map(({ choices: _choices, ...helper }) => helper),
    schedule: { ...plan.schedule, dishes: plan.schedule.dishes.map((dish) => ({ ...dish, assigneeUserId: byKey.get(dish.key) })) },
  };
}

function handoff(plan: Dinner, ids: ReadonlySet<string>, assigneeUserId?: string): Dinner {
  const dishes = plan.schedule.dishes.map((dish) => ids.has(dish.id) ? { ...dish, assigneeUserId } : dish);
  return { ...plan, schedule: { ...plan.schedule, dishes } };
}

function roster(plan: Dinner | null): string {
  return plan?.helpers?.length ? helperCopy.roster(plan.helpers.map(({ userId, name }) =>
    helperCopy.entry(name ?? helperCopy.unnamed, dishNames(cookView(plan, userId).schedule.dishes) || helperCopy.picking),
  ).join("\n")) : helperCopy.noHelpers;
}

export function helperTurn(state: Conversation, text: string, intent: Intent, now: DateTime): Turn | null {
  let { plan } = state;
  if (plan?.practice) return null;
  const contact = state.contact;
  const host = state.owner ?? contact;
  const inHostChat = !state.owner;
  const member = plan?.helpers?.find(({ userId }) => userId === contact.id);
  const people = [...(state.helpers ?? []).filter(({ id }) => id !== contact.id), ...(inHostChat ? [] : [contact])];
  const enqueue: NoticeDraft[] = [];
  const reply = (body: string) => enqueue.push(notice(contact, member || inHostChat ? plan : null, body, now));
  const tellHost = (body: string) => enqueue.push(notice(host, plan, body, now));
  const end = (cancel?: Turn["cancel"]): Turn => ({ contact, plan, enqueue, cancel });
  const reschedule = () => {
    if (plan && active.has(plan.status)) enqueue.push(...dinnerReminders(host, plan, now, state.notices, people));
    return end("timed");
  };

  if (intent.kind === "join") {
    if (member && plan) {
      if (intent.code !== plan.joinCode) reply(helperCopy.busy);
      else if (!member.name) reply(helperCopy.askName);
      else {
        const own = cookView(plan, contact.id).schedule.dishes;
        reply(own.length ? helperCopy.taken(dishNames(own)) : choices(openDishes(plan)));
      }
    } else if (inHostChat && plan) reply(helperCopy.busy);
    else if (!plan || !state.owner || intent.code !== plan.joinCode || !inviteValid(plan, now)) reply(helperCopy.wrongCode);
    else if ((plan.helpers?.length ?? 0) >= 4) reply(helperCopy.full);
    else {
      plan = { ...plan, helpers: [...(plan.helpers ?? []), { userId: contact.id }] };
      contact.state = "IDLE";
      enqueue.push(notice(contact, plan, helperCopy.askName, now));
    }
    return end();
  }
  if (intent.kind === "helpers") {
    reply(roster(plan));
    return end();
  }
  if (member && plan) {
    const own = cookView(plan, contact.id);
    const assigned = own.schedule.dishes;
    const name = member.name ?? helperCopy.unnamed;
    const remove = intent.kind === "delete";
    if (intent.kind === "leave" || intent.kind === "stop" || remove) {
      plan = handoff({ ...plan, helpers: plan.helpers!.filter((entry) => entry !== member) },
        new Set(assigned.map(({ id }) => id)));
      if (assigned.length) tellHost(helperCopy.leftHost(name, dishNames(assigned)));
      if (remove) enqueue.push({ ...notice(contact, null, copy.deleted, now), userId: null });
      else reply(helperCopy.left);
      const result = reschedule();
      return remove ? { ...result, contact: null } : result;
    }
    if (!member.name || !assigned.length) {
      if (intent.kind !== "other" && !(member.name && intent.kind === "next")) {
        reply(member.name ? choices(openDishes(plan)) : helperCopy.askName);
        return end();
      }
      if (!member.name) {
        if (!/^\p{L}[\p{L}\p{M}'’-]{0,23}$/u.test(text)) reply(helperCopy.invalidName);
        else {
          const available = openDishes(plan);
          plan = { ...plan, helpers: plan.helpers!.map((entry) => entry === member
            ? { ...entry, name: text, choices: available.map(({ id }) => id) } : entry) };
          reply(choices(available));
        }
        return end();
      }
      const available = openDishes(plan);
      const offered = member.choices ?? available.map(({ id }) => id);
      const selected = selectDishes(intent.kind === "next" ? "next" : text, available, offered, plan, now);
      if (!selected.length) {
        plan = { ...plan, helpers: plan.helpers!.map((entry) => entry === member
          ? { ...entry, choices: available.map(({ id }) => id) } : entry) };
        reply(available.length ? helperCopy.unavailable + "\n" + choices(available) : helperCopy.noDish);
        return end();
      }
      plan = handoff(plan, new Set(selected.map(({ id }) => id)), contact.id);
      reply(helperCopy.taken(dishNames(selected)));
      tellHost(helperCopy.joined(name, dishNames(selected)));
      return reschedule();
    }

    const current = { ...contact, clock: host.clock };
    const upcoming = () => nextStep(own, now) ? nextReply(own, current, now) : helperCopy.noUpcoming;
    switch (intent.kind) {
      case "confirm":
        plan = { ...plan, helpers: plan.helpers!.map((entry) => entry === member ? { ...entry, ready: true } : entry) };
        reply(plan.status === "draft" ? helperCopy.ready : helperCopy.readyNow + " " + upcoming());
        break;
      case "next": reply(upcoming()); break;
      case "plan": reply(nextStep(own, now) ? remainingReply(own, current, now) : helperCopy.noUpcoming); break;
      case "done": {
        const sent = new Set(own.schedule.steps.filter(({ status }) => status === "sent").map(({ id }) => id));
        const ownNotices = state.notices.filter(({ userId }) => userId === contact.id);
        const result = markDone(own, current, ownNotices, now, helperCopy.noUpcoming);
        const finished = own.schedule.steps.filter((step) => sent.has(step.id) && step.status === "done");
        reply(result === helperCopy.noUpcoming && finished.length ? helperCopy.allDone : result);
        if (finished.length) tellHost(helperCopy.finished(name, finished.map(stepPhrase).join(", then ")));
        break;
      }
      case "late": {
        if (!own.schedule.steps.some(({ status }) => status === "pending")) {
          reply(helperCopy.noDelay);
          break;
        }
        const schedule = delayDishes(plan.schedule, new Set(assigned.map(({ id }) => id)), intent.minutes);
        if (!schedule) {
          reply(helperCopy.ovenDelay);
          break;
        }
        const previousFinish = latestFinish(plan);
        plan = { ...plan, schedule };
        reply(helperCopy.late(intent.minutes) + " " + nextReply(cookView(plan, contact.id), current, now));
        const finish = latestFinish(plan);
        const after = finish > previousFinish ? " " + helperCopy.dinnerMoved(formatClock(finish, host.clock)) : "";
        tellHost(helperCopy.lateHost(name, intent.minutes, dishNames(assigned)) + after);
        return reschedule();
      }
      default: reply(helperCopy.onlyYourDishes);
    }
    return end();
  }

  switch (intent.kind) {
    case "helper":
      if (!plan || now >= plan.schedule.eatAt) reply(helperCopy.noDinner);
      else {
        if (!inviteValid(plan, now)) plan = {
          ...plan, joinCode: inviteCode(), joinExpiresAt: now.plus({ hours: 24 }).toISO()!,
        };
        reply(helperCopy.invite(plan.joinCode!));
      }
      return end();
    case "leave": reply(helperCopy.noMembership); return end();
    case "updates":
      if (!plan) { reply(helperCopy.noDinner); return end(); }
      plan = { ...plan, helperUpdates: intent.enabled };
      reply(helperCopy.updates(intent.enabled));
      return reschedule();
    case "give": {
      const dish = plan && findDish(intent.dish, plan, now);
      const matches = plan?.helpers?.filter(({ name }) => name?.toLowerCase() === intent.name.toLowerCase()) ?? [];
      const selected = matches.length === 1 ? matches[0] : undefined;
      const recipient = people.find(({ id }) => id === selected?.userId);
      if (!plan || !dish || !selected?.name || !recipient) { reply(helperCopy.unknownAssignment); return end(); }
      const previous = people.find(({ id }) => id === dish.assigneeUserId);
      plan = handoff(plan, new Set([dish.id]), recipient.id);
      reply(helperCopy.reassigned(dish.label, selected.name));
      if (previous && previous.id !== recipient.id) enqueue.push(notice(previous, plan, helperCopy.reassignmentLost(dish.label), now));
      enqueue.push(notice(recipient, plan, helperCopy.assigned(dish.label), now));
      return reschedule();
    }
    default: return null;
  }
}
