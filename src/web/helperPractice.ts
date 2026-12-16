import { DateTime } from "luxon";
import { MemoryStore } from "../db/memory.ts";
import { helperCopy } from "../engine/copy.ts";
import { createLanguageService } from "../engine/language.ts";
import type { ContactIdentity } from "../engine/model.ts";
import { createEngine } from "../engine/router.ts";
import { dryRunLinq } from "../linq/client.ts";
import { createScheduler } from "../scheduler/loop.ts";

type Chat = "host" | "helper";
export type HelperPracticeMessage = { chat: Chat; side: "me" | "cue"; text: string };

const identities = Object.fromEntries((["host", "helper"] as const).map((chat) => [chat, {
  handleHash: "helper-practice-" + chat, chatId: chat, tz: "Africa/Lagos",
  zoneKnown: true, clock: "12h", service: "iMessage", countryCode: null, isTester: true,
} satisfies ContactIdentity])) as Record<Chat, ContactIdentity>;

export async function previewHelperHandoff(): Promise<HelperPracticeMessage[]> {
  const messages: HelperPracticeMessage[] = [];
  const store = new MemoryStore();
  const engine = createEngine(store, createLanguageService());
  let now: DateTime = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });
  const scheduler = createScheduler({
    store, now: () => now, client: dryRunLinq((text, chat) => messages.push({ chat: chat === "host" ? "host" : "helper", side: "cue", text })),
  });
  async function send(chat: Chat, text: string) {
    messages.push({ chat, side: "me", text });
    await engine.receive(identities[chat], text, now);
    await scheduler.tick();
  }

  // Only show the handoff and the first acknowledgement in the browser.
  await engine.receive(identities.host, helperCopy.practiceMenu, now);
  await scheduler.tick();
  messages.length = 0;
  await send("host", "HELPER");
  const id = store.contacts.get(identities.host.handleHash)!.id;
  await send("helper", "JOIN " + store.plans.get(id)!.joinCode);
  await send("helper", helperCopy.practiceName);
  await send("helper", "ANY");
  await send("helper", "OK");
  await send("host", "OK");
  const first = store.rows().find((row) => row.chatId === "helper" && row.kind === "step" && row.status === "pending");
  if (first) {
    now = first.sendAt;
    await scheduler.tick();
    await send("helper", "DONE");
  }
  return messages;
}
