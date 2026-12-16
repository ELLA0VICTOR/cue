import type { DateTime } from "luxon";
import { parseEatTime, parseMenuFallback, resolveEatTime } from "../../planner/parseMenu.ts";
import { withOvenPlan } from "../../planner/ovenSchedule.ts";
import type { ParsedMenu } from "../../planner/parseMenu.ts";
import { scheduleMenu } from "../../planner/schedule.ts";
import type { Schedule, ScheduleBuilder } from "../../planner/schedule.ts";
import { copy, planReply } from "../copy.ts";
import type { LanguageService } from "../language.ts";
import type { Contact, Dinner } from "../model.ts";
import { practiceClock } from "./practice.ts";

function assignIds(schedule: Schedule): Schedule {
  const dishes = new Map(schedule.dishes.map(({ id }) => [id, crypto.randomUUID()]));
  const ids = new Map(schedule.steps.map(({ id }) => [id, crypto.randomUUID()]));
  const overnight = new Set(schedule.overnightSteps.map(({ id }) => ids.get(id)));
  const steps = schedule.steps.map((step) => ({
    ...step,
    id: ids.get(step.id)!,
    dishId: dishes.get(step.dishId)!,
    dependsOn: step.dependsOn.map((id) => ids.get(id)!),
  }));
  return {
    ...schedule, steps,
    dishes: schedule.dishes.map((dish) => ({ ...dish, id: dishes.get(dish.id)! })),
    overnightSteps: steps.filter(({ id }) => overnight.has(id)),
  };
}

export async function planDinner(
  menu: ParsedMenu, text: string, contact: Contact, now: DateTime, mode: Dinner["mode"],
  requested?: DateTime, build: ScheduleBuilder = scheduleMenu,
): Promise<Dinner | null> {
  const eatAt = requested ?? (menu.eatTime ? resolveEatTime(menu.eatTime, now, contact.tz) : null);
  if (!eatAt?.isValid || !menu.items.length) return null;
  const schedule = assignIds(withOvenPlan(await build(menu, eatAt, now, { quietHours: mode === "real" }), now));
  return {
    id: crypto.randomUUID(), menuRaw: text, menu, mode, schedule, createdAt: now,
    status: mode === "practice" ? "cooking" : "draft",
    practice: mode === "practice" ? practiceClock(schedule, now) : undefined,
  };
}

export function initialPlanReply(plan: Dinner, contact: Contact): string {
  return planReply(plan.schedule, contact.clock, contact.city);
}

export async function editDraft(
  input: string, draft: Dinner, contact: Contact, now: DateTime, language: LanguageService, build: ScheduleBuilder,
): Promise<Dinner | null> {
  const party = input.match(/^for\s+(\d+)(?:\s+(?:people|guests|adults))?[.!]?$/i);
  const clock = /^(?:(?:eat|dinner|at|by|in|tomorrow|today|christmas)\b|\d)/i.test(input)
    ? parseEatTime(input, now.setZone(contact.tz)) : null;
  const fallback = parseMenuFallback(input, now.setZone(contact.tz));
  const dish = !fallback.eatTime && fallback.items.length === 1 ? fallback.items[0] : undefined;
  const dishCount = dish?.servings ?? undefined;
  if (!party && !clock && dishCount === undefined) return null;
  const parsed = { ...(draft.menu ?? await language.parseMenu(draft.menuRaw, now.setZone(contact.tz))) };
  if (party) {
    const count = Number(party[1]);
    if (!Number.isSafeInteger(count) || count < 1) return null;
    parsed.defaultServings = count;
  }
  if (dish && dishCount !== undefined) {
    if (!parsed.items.some((item) => item.dishKey === dish.dishKey)) return null;
    parsed.items = parsed.items.map((item) => item.dishKey === dish.dishKey ? { ...item, servings: dishCount } : item);
  }
  if (clock) parsed.eatTime = clock;
  const requested = clock ? undefined : draft.schedule.eatAt;
  return planDinner(parsed, draft.menuRaw, contact, now, draft.mode, requested, build);
}

export function menuFollowUp(contact: Contact, text: string, mode: Dinner["mode"], why: "city" | "time" | "menu"): string {
  contact.state = why === "city" ? "ASK_TZ" : "AWAIT_MENU";
  contact.draft = why === "menu" ? undefined : { text, mode };
  return why === "city" ? copy.askCity : why === "time" ? copy.askTime : copy.unknownMenu;
}
