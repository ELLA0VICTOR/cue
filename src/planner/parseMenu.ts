import { DateTime } from "luxon";
import { z } from "zod";
import { dishes, isDishKey, stepKinds } from "./dishes.ts";
import type { DishWeight } from "./dishes.ts";

const menuItemSchema = z.object({
  dishKey: z.string(),
  label: z.string().trim().min(1),
  servings: z.int().positive().nullable(),
  notes: z.string().nullable(),
  custom: z.object({
    steps: z.array(z.object({
      text: z.string().trim().min(1),
      minutes: z.int().positive(),
      kind: z.enum(stepKinds),
    })).min(1),
    finishBeforeEatMin: z.int().nonnegative(),
  }).nullable(),
}).refine(({ dishKey, custom, label }) =>
  dishKey === "custom" ? custom !== null && !resolveDishAlias(label) : isDishKey(dishKey) && custom === null,
  { path: ["dishKey"], message: "Use a library key or supply steps for a custom dish" },
);

const eatTimeSchema = z.object({
  hour: z.int().min(0).max(23),
  minute: z.int().min(0).max(59),
  dayHint: z.string().nullable(),
});

export const parsedMenuSchema = z.object({
  items: z.array(menuItemSchema),
  eatTime: eatTimeSchema.nullable(),
  defaultServings: z.int().positive().nullable(),
});

export type MenuItem = z.infer<typeof menuItemSchema>;
export type EatTime = z.infer<typeof eatTimeSchema>;
export type ParsedMenu = z.infer<typeof parsedMenuSchema>;

const aliases = new Map(Object.values(dishes).flatMap(({ key, aliases }) =>
  aliases.map((alias) => [alias, key] as const),
));
const aliasPattern = [...aliases.keys()].sort((a, b) => b.length - a.length)
  .map((alias) => alias.replace(/ /g, "[ \\-]+")).join("|");

function resolveDishAlias(label: string) {
  return aliases.get(label.trim().toLowerCase().replace(/[ ‐‑–-]+/g, " "));
}

const relativeTime = /\b(?:eat(?:ing)?\s+|dinner\s+)?in\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i;
const markedTime = /\b(?:eat(?:ing)?\s+(?:at\s+)?|dinner(?:\s+is)?\s+at\s+|serv(?:e|ing)\s+at\s+|ready\s+(?:at|by)\s+|by\s+|at\s+)(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)?(?![\d:])/gi;
const clockTime = /\b(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)(?![a-z])|\b(\d{1,2}):(\d{2})(?![\d:])/gi;
const dateHint = /\b(\d{4}-\d{2}-\d{2}|christmas(?: day)?|dec(?:ember)?\.?\s+25(?:th)?|tomorrow|today|tonight)\b/i;
const clauseBoundary = /[,;!?\n]|\.(?!\d)|\band\b|&/i;
const weightPattern = /\b(\d+(?:\.\d+)?)\s*[- ]?\s*(kg|kilograms?|lb|lbs|pounds?)\b/i;
const partyPattern = /\b(?:for\s+(\d+)\s+(?:people|guests|adults)\b|(?:feeding|serves)\s+(\d+)\b)/i;

function servingCount(value: string | undefined): number | null {
  const count = Number(value);
  return Number.isSafeInteger(count) && count > 0 ? count : null;
}

function parseClock(
  hourText: string | undefined, minuteText: string | undefined, meridiem: string | undefined,
  dayHint: string | null,
): EatTime | null {
  let hour = Number(hourText);
  const minute = Number(minuteText ?? 0);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (meridiem.toLowerCase().startsWith("p") ? 12 : 0);
  } else if (hour >= 1 && hour <= 11 && !hourText?.startsWith("0")) {
    hour += 12;
  }
  return { hour, minute, dayHint };
}

export function parseEatTime(input: string, now: DateTime): EatTime | null {
  const relative = input.match(relativeTime);
  if (relative) {
    const minutes = Math.ceil(Number(relative[1]) * (/^h/i.test(relative[2]!) ? 60 : 1));
    if (!Number.isSafeInteger(minutes) || minutes <= 0) return null;
    const time = now.plus({ minutes }).startOf("minute");
    const dayHint = time.toISODate();
    return dayHint ? { hour: time.hour, minute: time.minute, dayHint } : null;
  }

  const dayHint = input.match(dateHint)?.[1]?.toLowerCase() ?? null;
  const marked = input.matchAll(markedTime);
  const bare = input.matchAll(clockTime);
  for (const match of [...marked, ...bare]) {
    const time = parseClock(match[1] ?? match[4], match[2] ?? match[5], match[3], dayHint);
    if (time) return time;
  }
  return null;
}

export function resolveEatTime(time: EatTime, now: DateTime, zone: string): DateTime {
  const localNow = now.setZone(zone);
  const hint = time.dayHint?.trim().toLowerCase();
  let day = localNow;

  if (hint === "tomorrow") {
    day = day.plus({ days: 1 });
  } else if (hint && /^(?:christmas(?: day)?|dec(?:ember)?\.?\s+25(?:th)?)$/.test(hint)) {
    day = localNow.set({ month: 12, day: 25 });
    if (day.startOf("day") < localNow.startOf("day")) day = day.plus({ years: 1 });
  } else if (hint && /^\d{4}-\d{2}-\d{2}$/.test(hint)) {
    day = DateTime.fromISO(hint, { zone });
  }

  const eatAt = day.set({
    hour: time.hour, minute: time.minute, second: 0, millisecond: 0,
  });
  return !hint && eatAt < localNow ? eatAt.plus({ days: 1 }) : eatAt;
}

export function readDishWeight(notes: string): DishWeight | undefined {
  const weight = notes.match(weightPattern);
  if (!weight) return undefined;
  const value = Number(weight[1]);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return { value, unit: /^k/i.test(weight[2]!) ? "kg" : "lb" };
}

export function parseMenuFallback(input: string, now: DateTime): ParsedMenu {
  const normalized = input.replace(/[‐‑–]/g, "-");
  const matches = [...normalized.matchAll(new RegExp(`\\b(?:${aliasPattern})\\b`, "gi"))];
  const explicitParty = normalized.match(partyPattern);
  const partyPrefix = normalized.slice(0, matches[0]?.index ?? 0).match(/\bfor\s+(\d+)\s*[:,]?\s*$/i);
  let defaultServings = servingCount(explicitParty?.[1] ?? explicitParty?.[2] ?? partyPrefix?.[1]);
  const bareCounts: number[] = [];
  const items: MenuItem[] = matches.map((match, index) => {
    const label = match[0];
    const dishKey = resolveDishAlias(label)!;
    const previous = matches[index - 1];
    const next = matches[index + 1];
    const before = normalized.slice(previous ? previous.index + previous[0].length : 0, match.index);
    const after = normalized.slice(match.index + label.length, next?.index);
    const prefix = before.split(clauseBoundary).at(-1) ?? "";
    const suffix = after
      .replace(/\b(?:eat(?:ing)?|dinner|serve|by|at|in)\b[\s\S]*/i, "")
      .split(clauseBoundary)[0] ?? "";
    const afterDish = suffix.match(/^\s*(for\b|x|:|\()\s*(\d+)\b(?![.]\d|\s*(?:kg|kilograms?|lb|lbs|pounds?|people|guests|adults)\b)/i);
    const servings = servingCount(afterDish?.[2]
      ?? prefix.match(/\b(\d+)\s+(?:servings?|portions?)\s+of\s*$/i)?.[1]);
    if (afterDish?.[1]?.toLowerCase() === "for" && servings !== null
      && /^\s*for\s+\d+(?:\s+with\s*)?\s*$/i.test(suffix)) bareCounts.push(index);
    const weight = readDishWeight(suffix) ?? readDishWeight(prefix);
    const modifiers = [
      weight ? `${weight.value} ${weight.unit}` : null,
      ...(`${prefix} ${suffix}`.match(/\b(?:not frozen|already thawed|frozen|already marinated|store[- ]bought|hen)\b/gi) ?? []),
    ].filter(Boolean);
    return {
      dishKey, label, servings,
      notes: modifiers.length ? modifiers.join(", ").toLowerCase() : null,
      custom: null,
    };
  });
  if (defaultServings === null && items.length > 1 && bareCounts.length === 1) {
    const dish = items[bareCounts[0]!]!;
    defaultServings = dish.servings;
    dish.servings = null;
  }
  return {
    items,
    eatTime: parseEatTime(normalized, now),
    defaultServings,
  };
}
