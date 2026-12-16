import type { DateTime } from "luxon";
import { parseMenuFallback } from "../planner/parseMenu.ts";

export type Intent =
  | { kind: "greet" | "demo" | "confirm" | "done" | "next" | "plan" | "stop" | "delete" | "help" | "helper" | "helpers" | "leave" }
  | { kind: "join"; code: string }
  | { kind: "give"; dish: string; name: string }
  | { kind: "updates"; enabled: boolean }
  | { kind: "practice"; menu?: string }
  | { kind: "late"; minutes: number }
  | { kind: "skip"; dish: string }
  | { kind: "menu" | "other"; text: string };

const standalone = [
  ["stop", /^(?:stop(?:all)?|cancel|unsubscribe|end|quit|revoke|opt[ -]?out)$/i],
  ["delete", /^delete(?: my data)?$/i],
  ["greet", /^(?:hi|hello|hey|start|menu)$/i],
  ["demo", /^(?:demo|try)$/i],
  ["confirm", /^(?:ok(?:ay)?|yes|go|start cooking|👍[🏻🏼🏽🏾🏿]?)$/i],
  ["done", /^(?:done|did it|✅|finished)$/i],
  ["next", /^(?:next|what['’]s next\??|now\??)$/i],
  ["plan", /^(?:plan|schedule|show plan)$/i],
  ["help", /^(?:help|\?)$/i],
  ["helper", /^(?:helper|add helper|invite)$/i],
  ["helpers", /^helpers$/i],
  ["leave", /^leave$/i],
] as const;
const latePattern = /^(?:late(?:\s+(\d+)(?:\s*(?:m|min(?:ute)?s?))?)?|(?:running\s+)?(\d+)\s*(?:m|min(?:ute)?s?)\s+(?:late|behind)|behind)$/i;

export function detectIntent(input: string, now: DateTime): Intent {
  const text = input.trim();
  const command = text.replace(/[.!]+$/, "").trimEnd();
  for (const [kind, pattern] of standalone) {
    if (pattern.test(command)) return { kind };
  }
  const join = command.match(/^join(?:\s+(.*))?$/i);
  if (join) return { kind: "join", code: (join[1] ?? "").toUpperCase() };
  const give = command.match(/^give\s+(.+?)\s+to\s+(.+)$/i);
  if (give) return { kind: "give", dish: give[1]!, name: give[2]! };
  const updates = command.match(/^updates\s+(on|off)$/i);
  if (updates) return { kind: "updates", enabled: updates[1]!.toLowerCase() === "on" };

  const late = command.match(latePattern);
  if (late) {
    const minutes = Number(late[1] ?? late[2] ?? 15);
    if (Number.isSafeInteger(minutes) && minutes > 0) return { kind: "late", minutes };
  }
  const skip = command.match(/^skip\s+(.+)$/i);
  if (skip) return { kind: "skip", dish: skip[1]! };
  const practice = text.match(/^practice(?:\s*[:,-]\s*|\s+)?(.*)$/is);
  if (practice && /^practice(?:\b|$)/i.test(text)) {
    return { kind: "practice", menu: practice[1]?.trim() || undefined };
  }
  const menu = parseMenuFallback(text, now);
  return menu.items.length && menu.eatTime ? { kind: "menu", text } : { kind: "other", text };
}
