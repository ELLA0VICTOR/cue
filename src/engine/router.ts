import type { DateTime } from "luxon";
import { copy, formatClock, helperCopy, planReply } from "./copy.ts";
import { detectIntent } from "./intents.ts";
import { redactHandles, stripLinks } from "./language.ts";
import type { LanguageService } from "./language.ts";
import { parseEatTime, parseMenuFallback } from "../planner/parseMenu.ts";
import { scheduleMenu } from "../planner/schedule.ts";
import type { ScheduleBuilder } from "../planner/schedule.ts";
import { shiftSchedule, skipDish } from "../planner/shift.ts";
import { editDraft, initialPlanReply, menuFollowUp, planDinner } from "./flows/planning.ts";
import { findDish, markDone, nextReply, remainingReply } from "./flows/cooking.ts";
import { afterPracticeGap, lastPracticeText, practiceClock, usedPracticeTexts } from "./flows/practice.ts";
import { notice, reminders } from "./flows/reminders.ts";
import { dinnerReminders, helperTurn, hostCookView, keepHelpers } from "./flows/helpers.ts";
import type { ContactIdentity, Conversation, ConversationStore, Dinner, NoticeDraft, Turn } from "./model.ts";

export function createEngine(
  store: ConversationStore, language: LanguageService, build: ScheduleBuilder = scheduleMenu,
  options: { practiceOnConfirm?: boolean } = {},
) {
  return {
    async receive(identity: ContactIdentity, rawText: string, now: DateTime, eventId?: string): Promise<void> {
      const text = redactHandles(rawText);
      if (!text) return;
      const intent = detectIntent(text, now);
      const joinCode = intent.kind === "join" && /^[A-Z0-9]{6,12}$/.test(intent.code) ? intent.code : undefined;
      await store.runTurn(identity, now, (state) => decide(state, text, now, language, build, options.practiceOnConfirm), eventId, joinCode);
    },
  };
}

async function decide(
  state: Conversation, text: string, now: DateTime, language: LanguageService, build: ScheduleBuilder,
  practiceOnConfirm = false,
): Promise<Turn> {
  const contact = { ...state.contact };
  const firstContact = contact.state === "NEW";
  contact.lastSeenAt = now;
  let plan = state.plan;
  let cancel: Turn["cancel"];
  const enqueue: NoticeDraft[] = [];
  const localNow = () => now.setZone(contact.tz);
  const intent = detectIntent(text, localNow());
  const finish = (): Turn => ({ contact, plan, cancel, enqueue });
  const helper = helperTurn({ ...state, contact }, text, intent, now);
  if (helper) return helper;
  const remaining = (dinner: Dinner) => nextReply(hostCookView(dinner), contact, now);
  const scheduleTexts = (dinner: Dinner) => dinnerReminders(contact, dinner, now, state.notices, state.helpers);

  function startPractice(dinner: Dinner): void {
    plan = dinner;
    contact.draft = undefined;
    contact.state = "PRACTICE";
    enqueue.push(...reminders(contact, dinner, now));
  }

  function reply(body: string, reschedule = true): void {
    const safe = firstContact ? stripLinks(body) : body;
    if (plan?.practice && plan.status === "cooking") {
      const used = usedPracticeTexts(state.notices);
      if (used.length >= 5) return;
      const when = afterPracticeGap(now, lastPracticeText(state.notices));
      const draft = notice(contact, plan, safe, when);
      enqueue.push(draft);
      if (reschedule) {
        cancel = "timed";
        enqueue.push(...reminders(contact, plan, now, [...state.notices, {
          ...draft, status: "pending", attempts: 0, nudged: false,
        }]));
      }
    } else {
      enqueue.push(notice(contact, plan, safe, now));
    }
  }

  async function takeMenu(source: string, mode: Dinner["mode"]): Promise<void> {
    const menuText = stripLinks(source);
    const menu = await language.parseMenu(menuText, localNow());
    if (!menu.items.length) {
      reply(menuFollowUp(contact, menuText, mode, "menu"));
      return;
    }
    if (mode === "real" && !contact.zoneKnown) {
      reply(menuFollowUp(contact, menuText, mode, "city"));
      return;
    }
    if (!menu.eatTime && mode === "practice") menu.eatTime = parseEatTime("eat in 3 hours", localNow());
    if (!menu.eatTime) {
      reply(menuFollowUp(contact, menuText, mode, "time"));
      return;
    }
    if (contact.clock === "24h" && /\b\d{1,2}(?::\d{2})?\s*[ap]\.?m\b/i.test(menuText)) contact.clock = "12h";
    const dinner = await planDinner(menu, menuText, contact, now, mode, undefined, build);
    if (!dinner) {
      reply(menuFollowUp(contact, menuText, mode, "time"));
      return;
    }
    plan = dinner;
    contact.draft = undefined;
    if (dinner.practice) {
      startPractice(dinner);
    } else {
      contact.state = "AWAIT_CONFIRM";
      reply(initialPlanReply(dinner, contact));
    }
  }

  switch (intent.kind) {
    case "stop": {
      cancel = "all";
      const wasPractice = Boolean(plan?.practice);
      if (plan) plan = { ...plan, status: "cancelled" };
      contact.state = "IDLE";
      contact.draft = undefined;
      if (wasPractice && usedPracticeTexts(state.notices).length < 6) {
        enqueue.push(notice(contact, plan, copy.stop, afterPracticeGap(now, lastPracticeText(state.notices))));
      } else if (!wasPractice) reply(copy.stop);
      return finish();
    }
    case "delete": {
      const draft = notice(contact, null, copy.deleted, now);
      return { contact: null, plan: null, cancel: "all", enqueue: [{ ...draft, userId: null }] };
    }
    case "help": reply(copy.help); return finish();
    case "demo": await takeMenu(copy.practiceSample, "practice"); return finish();
    case "practice": {
      if (!intent.menu && plan?.status === "draft" && plan.menu) {
        const rehearsal = await planDinner(plan.menu, plan.menuRaw, contact, now, "practice", plan.schedule.eatAt, build);
        if (rehearsal) startPractice(rehearsal);
      } else await takeMenu(intent.menu ?? (plan?.status === "draft" ? plan.menuRaw : copy.practiceSample), "practice");
      return finish();
    }
    case "greet":
      if (firstContact) {
        contact.state = "AWAIT_MENU";
        reply(copy.greeting);
      } else reply(copy.askMenu);
      return finish();
    case "confirm":
      if (plan?.status === "draft") {
        if (plan.schedule.startsAt <= now) {
          const menu = plan.menu ?? await language.parseMenu(plan.menuRaw, localNow());
          const refreshed = await planDinner(menu, plan.menuRaw, contact, now, plan.mode, plan.schedule.eatAt, build);
          if (refreshed) {
            plan = keepHelpers(plan, refreshed);
            reply(planReply(plan.schedule, contact.clock, contact.city));
          }
        } else if (practiceOnConfirm) {
          plan = { ...plan, mode: "practice", status: "cooking", practice: practiceClock(plan.schedule, now) };
          contact.state = "PRACTICE";
          const first = formatClock(plan.schedule.startsAt, contact.clock);
          const confirmation = notice(contact, plan, copy.confirm(first), now);
          enqueue.push(confirmation, ...reminders(contact, plan, now, [...state.notices, {
            ...confirmation, status: "pending", attempts: 0, nudged: false,
          }]));
        } else {
          plan = { ...plan, status: "confirmed" };
          contact.state = "COOKING";
          const timed = scheduleTexts(plan);
          enqueue.push(...timed);
          const first = timed.find(({ userId, kind }) => userId === contact.id && kind === "step")?.sendAt;
          const time = formatClock((first ?? hostCookView(plan).schedule.eatAt).setZone(contact.tz), contact.clock);
          reply(!first && plan.helpers?.length ? helperCopy.hostConfirm(time) : copy.confirm(time));
        }
      } else reply(plan ? remaining(plan) : copy.noPlan);
      return finish();
    case "done":
      reply(plan && plan.status !== "draft" ? markDone(hostCookView(plan), contact,
        state.notices.filter(({ userId }) => userId === contact.id), now) : copy.noStep);
      return finish();
    case "next": reply(plan ? remaining(plan) : copy.noPlan); return finish();
    case "plan": reply(plan ? remainingReply(hostCookView(plan), contact, now) : copy.noPlan); return finish();
    case "late":
      if (plan && plan.schedule.eatAt.plus({ minutes: intent.minutes }).isValid) {
        plan = { ...plan, schedule: shiftSchedule(plan.schedule, intent.minutes) };
        const message = copy.late(intent.minutes, formatClock(hostCookView(plan).schedule.eatAt, contact.clock));
        if (plan.status === "draft") {
          reply(`${message}\n${planReply(plan.schedule, contact.clock, contact.city)}`);
        } else {
          cancel = "timed";
          reply(`${message}\n${remaining(plan)}`);
          if (!plan.practice) enqueue.push(...scheduleTexts(plan));
          else if (!enqueue.length) enqueue.push(...reminders(contact, plan, now, state.notices));
        }
      } else reply(copy.noPlan);
      return finish();
    case "skip": {
      const dish = plan && findDish(intent.dish, plan, localNow());
      if (!plan || !dish) reply(plan ? copy.notInPlan : copy.noPlan);
      else {
        plan = { ...plan, schedule: skipDish(plan.schedule, dish.id) };
        cancel = "timed";
        reply(`${copy.skipped(dish.label)} ${remaining(plan)}`);
        if (plan.status !== "draft" && (!plan.practice || !enqueue.length)) {
          enqueue.push(...scheduleTexts(plan));
        }
      }
      return finish();
    }
    case "helper":
    case "join":
    case "helpers":
    case "leave":
    case "give":
    case "updates":
      reply(copy.help);
      return finish();
    case "menu":
    case "other":
      break;
  }

  if (contact.state === "ASK_TZ" && contact.draft && intent.kind !== "menu") {
    const location = await language.cityZone(text);
    if (!location) reply(copy.unknownCity);
    else {
      contact.tz = location.zone;
      contact.city = stripLinks(redactHandles(location.city));
      contact.zoneKnown = true;
      await takeMenu(contact.draft.text, contact.draft.mode);
    }
  } else if (intent.kind === "menu") {
    await takeMenu(text, "real");
  } else if (contact.draft && parseEatTime(text, localNow())) {
    await takeMenu(`${contact.draft.text}\n${text}`, contact.draft.mode);
  } else {
    const cooking = Boolean(plan && plan.status !== "draft");
    const fallback = parseMenuFallback(text, localNow());
    const changed = plan?.status === "draft"
      ? await editDraft(text, plan, contact, now, language, build) : null;
    if (changed) {
      plan = plan ? keepHelpers(plan, changed) : changed;
      reply(initialPlanReply(plan, contact));
    } else {
      const looksLikeMenu = fallback.items.length > 0 && !text.endsWith("?");
      const classified = looksLikeMenu ? "menu" : await language.classify(text, cooking);
      if (classified === "menu") await takeMenu(text, "real");
      else if (classified === "question" && cooking && plan) {
        const context = plan.schedule.dishes.map((dish) => dish.label).join(", ");
        reply(await language.answerCooking(text, context) ?? copy.offTopic);
      } else if (firstContact) {
        contact.state = "AWAIT_MENU";
        reply(copy.greeting);
      } else reply(copy.offTopic);
    }
  }
  return finish();
}
