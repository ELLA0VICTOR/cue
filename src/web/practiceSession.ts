import { DateTime } from "luxon";
import { MemoryStore } from "../db/memory.ts";
import { webPracticeCopy } from "../engine/copy.ts";
import { planTime, usedPracticeTexts } from "../engine/flows/practice.ts";
import { createLanguageService } from "../engine/language.ts";
import type { ContactIdentity } from "../engine/model.ts";
import { createEngine } from "../engine/router.ts";
import { dryRunLinq } from "../linq/client.ts";
import { createScheduler } from "../scheduler/loop.ts";

export type PracticeAction = "OK" | "DONE" | "LATE 20";
type Bubble = { side: "cue" | "me"; body: string };

export const practiceAcceleration = 6;
export const practiceStart = DateTime.fromISO("2026-12-25T13:00:00", { zone: "Africa/Lagos" });
const identity: ContactIdentity = {
  handleHash: "web-practice", chatId: "web-practice", tz: "Africa/Lagos",
  zoneKnown: true, clock: "12h", service: "iMessage", countryCode: null, isTester: true,
};

export async function createWebPractice() {
  let now: DateTime = practiceStart;
  function runtime(store = new MemoryStore(), messages: Bubble[] = []) {
    const engine = createEngine(store, createLanguageService(), undefined, { practiceOnConfirm: true });
    const client = dryRunLinq((body) => messages.push({ side: "cue", body }));
    const scheduler = createScheduler({ store, client, now: () => now });
    return { engine, scheduler, store, messages };
  }
  let active = runtime();
  let checkpoint: { store: MemoryStore; messages: Bubble[]; now: DateTime } | undefined;
  await active.engine.receive(identity, webPracticeCopy.menu, now);
  active.messages.push({ side: "me", body: webPracticeCopy.menu });
  await active.scheduler.tick();

  function getPlan() {
    const contact = active.store.contacts.get(identity.handleHash)!;
    return active.store.plans.get(contact.id)!;
  }

  function read() {
    const plan = getPlan();
    const notices = active.store.rows();
    const cooking = plan.status === "cooking";
    const canReply = cooking && usedPracticeTexts(notices).length < 5;
    const time = plan.status === "done" ? plan.schedule.eatAt
      : plan.practice ? planTime(plan, now) : plan.schedule.startsAt;
    return {
      schedule: plan.schedule, time, messages: [...active.messages], status: plan.status,
      elapsedSeconds: plan.practice ? Math.floor(now.diff(plan.practice.startedAt).as("seconds") / practiceAcceleration) : 0,
      approve: plan.status === "draft",
      done: canReply && plan.schedule.steps.some(({ status }) => status === "sent"),
      late: canReply && plan.schedule.steps.some(({ status }) => status === "pending"),
      undo: checkpoint !== undefined,
    };
  }

  async function advance(ms: number) {
    if (getPlan().status !== "cooking" || ms <= 0) return;
    const target = now.plus(ms);
    for (;;) {
      const next = active.store.rows().find((row) => row.status === "pending" && row.sendAt <= target);
      if (!next || getPlan().status === "done") break;
      if (next.sendAt > now) now = next.sendAt;
      await active.scheduler.tick();
    }
    if (getPlan().status === "cooking") now = target;
  }

  async function send(action: PracticeAction) {
    const state = read();
    if (!(action === "OK" ? state.approve : action === "DONE" ? state.done : state.late)) return;
    checkpoint = action === "LATE 20" ? { store: active.store.fork(), messages: [...active.messages], now } : undefined;
    active.messages.push({ side: "me", body: action });
    await active.engine.receive(identity, action, now);
    await active.scheduler.tick();
  }

  function undo() {
    if (!checkpoint) return;
    now = checkpoint.now;
    active = runtime(checkpoint.store, checkpoint.messages);
    checkpoint = undefined;
  }

  return { read, send, advance, undo };
}
