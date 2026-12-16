import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { DateTime } from "luxon";
import { BRAND } from "../src/config.ts";
import { MemoryStore } from "../src/db/memory.ts";
import { contactIdentity } from "../src/engine/contacts.ts";
import { createLanguageService, redactHandles } from "../src/engine/language.ts";
import { createEngine } from "../src/engine/router.ts";
import { dryRunLinq } from "../src/linq/client.ts";
import { createLuxorPlanner } from "../src/luxor/planner.ts";
import { createScheduler } from "../src/scheduler/loop.ts";

const { values } = parseArgs({ options: {
  tz: { type: "string", default: "Africa/Lagos" },
  handle: { type: "string", default: "terminal" },
  now: { type: "string" },
  luxor: { type: "boolean", default: false },
} });
let now: DateTime = values.now ? DateTime.fromISO(values.now, { zone: values.tz }) : DateTime.now().setZone(values.tz);
if (!now.isValid) throw new Error("Use an IANA time zone and an ISO date/time for --now");

const store = new MemoryStore();
let speaker = "host";
let multiple = false;
const client = dryRunLinq((body, chatId) => console.log(`[${now.toFormat("HH:mm:ss")}] ${BRAND.name}${multiple ? " → " + chatId : ""}: ${body}`));
const planner = values.luxor ? createLuxorPlanner(process.env.LUXOR_API_KEY?.trim()) : undefined;
if (values.luxor && !process.env.LUXOR_API_KEY?.trim()) throw new Error("LUXOR_API_KEY is required for --luxor");
const engine = createEngine(store, createLanguageService(), planner?.schedule);
const scheduler = createScheduler({ store, client, now: () => now, softLimit: Number.MAX_SAFE_INTEGER });
const identityFor = (who: string) => contactIdentity({
  handle: who === "host" ? values.handle : who, chatId: who, service: "iMessage", salt: "cue-terminal-only",
  testerHashes: [], defaultTz: values.tz, zoneOverride: values.tz,
});

function fastForwardMs(argument: string): number | null {
  if (!/^(?:\s*\d+\s*[dhms])+\s*$/i.test(argument)) return null;
  const unit: Record<string, number> = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
  const ms = [...argument.matchAll(/(\d+)\s*([dhms])/gi)]
    .reduce((sum, match) => sum + Number(match[1]) * unit[match[2]!.toLowerCase()]!, 0);
  return Number.isSafeInteger(ms) && ms > 0 && now.plus(ms).isValid ? ms : null;
}

async function advance(ms: number): Promise<void> {
  const target = now.plus(ms);
  for (;;) {
    const next = store.rows().find((row) => row.status === "pending" && row.sendAt <= target);
    if (!next) break;
    if (next.sendAt > now) now = next.sendAt;
    await scheduler.tick();
  }
  now = target;
  console.log(`[${now.toFormat("HH:mm:ss")}] clock`);
}

const terminal = process.stdin.isTTY ?? false;
const lines = createInterface({ input: process.stdin, output: process.stdout, terminal });
console.log(`${BRAND.name} simulator · ${now.toISO()} · /ff 30m advances the clock, /quit exits`);
if (terminal) lines.setPrompt("> ");
if (terminal) lines.prompt();
for await (const line of lines) {
  const input = line.trim();
  if (input === "/quit") break;
  if (/^\/as [a-z][a-z0-9-]{0,23}$/i.test(input)) {
    speaker = input.slice(4).toLowerCase();
    multiple = true;
  } else if (input.startsWith("/ff ")) {
    const ms = fastForwardMs(input.slice(4));
    if (ms === null) console.log("Use /ff 30m, /ff 20s, or /ff 2h15m");
    else await advance(ms);
  } else if (input) {
    if (!terminal || multiple) console.log(`[${now.toFormat("HH:mm:ss")}] ${multiple ? speaker : "You"}: ${redactHandles(input)}`);
    await engine.receive(identityFor(speaker), input, now);
    await scheduler.tick();
  }
  if (terminal) lines.prompt();
}
lines.close();
if (planner) console.log("Luxor planner run", JSON.stringify(planner.latestRun()));
