import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "../src/db/memory.ts";
import { createLanguageService } from "../src/engine/language.ts";
import type { ContactIdentity } from "../src/engine/model.ts";
import { createEngine } from "../src/engine/router.ts";
import { dryRunLinq } from "../src/linq/client.ts";
import { createScheduler } from "../src/scheduler/loop.ts";
import { previewHelperHandoff } from "../src/web/helperPractice.ts";

function kitchen() {
  let now: DateTime = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });
  const identity = (chatId: string): ContactIdentity => ({
    chatId, handleHash: chatId, tz: "Africa/Lagos", clock: "12h", service: "iMessage",
    zoneKnown: true, countryCode: null, isTester: true,
  });
  const sent: { chat: string; body: string }[] = [];
  const store = new MemoryStore();
  const engine = createEngine(store, createLanguageService());
  const scheduler = createScheduler({
    store, now: () => now, client: dryRunLinq((body, chat) => sent.push({ chat, body })),
  });
  async function send(chat: string, text: string) {
    await engine.receive(identity(chat), text, now);
    await scheduler.tick();
  }
  const replies = (chat: string) => sent.filter((row) => row.chat === chat).map(({ body }) => body);
  const plan = () => store.plans.get(store.contacts.get("host")!.id)!;
  const pending = () => store.rows().filter((row) => row.status === "pending" && row.kind === "step");
  async function invite(menu = "jollof and dodo, eat at 7 PM") {
    await send("host", menu);
    await send("host", "HELPER");
    return plan().joinCode!;
  }
  async function join(chat = "ada", name = "Ada", code = plan().joinCode!) {
    await send(chat, "JOIN " + code.toLowerCase());
    await send(chat, name);
  }
  async function advance(target: DateTime) {
    for (;;) {
      const row = store.rows().find((entry) => entry.status === "pending" && entry.sendAt <= target);
      if (!row) break;
      if (row.sendAt > now) now = row.sendAt;
      await scheduler.tick();
    }
    now = target;
  }
  return { store, advance, invite, join, send, plan, pending, replies };
}

describe("shared dinner helpers", () => {
  it("routes a helper's OK, LATE and DONE to the host's existing plan and delivers separate batches", async () => {
    const k = kitchen();
    const code = await k.invite();
    expect(code).toMatch(/^[A-Z0-9]{8}$/);
    expect(k.replies("host").at(-1)).toBe("Ask a helper to text activate, then JOIN " + code + " to this number.");
    await k.join();
    expect(k.replies("ada").at(-1)).toMatch(/Which dish will you take/);
    await k.send("ada", "dodo");
    await k.send("ada", "OK");
    expect(k.plan().helpers?.[0]?.ready).toBe(true);
    expect(k.replies("host").at(-1)).toBe("Ada joined and took Dodo.");
    await k.send("host", "HELPERS");
    expect(k.replies("host").at(-1)).toBe("Helpers\nAda — Dodo");
    await k.send("host", "OK");

    const original = k.plan();
    await k.send("ada", "LATE 20");
    expect(k.plan().id).toBe(original.id);
    expect(k.store.plans.size).toBe(1);
    expect(k.plan().schedule.eatAt.toMillis()).toBe(original.schedule.eatAt.toMillis());
    for (const step of k.plan().schedule.steps) {
      const prior = original.schedule.steps.find(({ id }) => step.id === id)!;
      expect(step.startsAt.diff(prior.startsAt, "minutes").minutes).toBe(step.dishKey === "dodo" ? 20 : 0);
    }
    expect(k.replies("host").at(-1)).toMatch(/^Ada moved Dodo back 20 min/);
    expect(k.replies("ada").at(-1)).toMatch(/^I moved your remaining steps back 20 min/);
    expect(k.pending().filter(({ chatId }) => chatId === "host").every(({ body }) => !body.includes("Dodo:"))).toBe(true);
    const ada = k.pending().filter(({ chatId }) => chatId === "ada");
    expect(ada).not.toHaveLength(0);
    expect(ada.every(({ body }) => body.includes("Dodo:") && !body.includes("Jollof"))).toBe(true);
    await k.advance(ada[0]!.sendAt);
    const before = k.plan().schedule.steps.filter(({ dishKey, status }) => dishKey === "jollof_rice" && status === "done");
    await k.send("ada", "DONE");
    expect(k.replies("host").at(-1)).toMatch(/^Ada finished: peel and slice the plantains/);
    expect(k.plan().schedule.steps.filter(({ dishKey, status }) => dishKey === "jollof_rice" && status === "done")).toEqual(before);
    const notified = k.replies("host").length;
    await k.send("ada", "DONE");
    expect(k.replies("host")).toHaveLength(notified);
  });

  it("keeps passive steps running when the helper texts DONE", async () => {
    const k = kitchen();
    await k.invite("moi moi and dodo, eat at 7 PM");
    await k.join();
    await k.send("ada", "moi moi");
    await k.send("host", "OK");
    await k.advance(k.pending().find(({ chatId }) => chatId === "ada")!.sendAt);
    const times = k.plan().schedule.steps.map(({ startsAt }) => startsAt.toMillis());
    const hostCount = k.replies("host").length;
    await k.send("ada", "DONE");
    expect(k.replies("ada").at(-1)).toMatch(/beans are soaking/i);
    expect(k.replies("host")).toHaveLength(hostCount);
    expect(k.plan().schedule.steps.map(({ startsAt }) => startsAt.toMillis())).toEqual(times);
  });

  it("tells the host the new dinner time when a helper's delay pushes dinner later", async () => {
    const k = kitchen();
    await k.invite("dodo, eat at 7 PM");
    await k.join();
    await k.send("ada", "dodo");
    await k.send("host", "OK");
    await k.send("ada", "LATE 20");
    expect(k.replies("host").at(-1)).toBe("Ada moved Dodo back 20 min. Dinner is now at 7:20 PM.");
    await k.send("host", "NEXT");
    expect(k.replies("host").at(-1)).toBe("Next at 7:20 PM: Eat!");
    const dinnerNotice = k.store.rows().find(({ kind, status }) => kind === "complete" && status === "pending");
    expect(dinnerNotice?.sendAt.toFormat("HH:mm")).toBe("19:20");
  });

  it("reports the dish delay alone when the planned serving time still works", async () => {
    const k = kitchen();
    await k.invite();
    await k.join();
    await k.send("ada", "jollof");
    await k.send("host", "OK");
    await k.send("ada", "LATE 5");
    expect(k.replies("host").at(-1)).toBe("Ada moved Jollof rice back 5 min.");
  });

  it("handles stale choices without giving a helper another dish by mistake", async () => {
    const k = kitchen();
    await k.invite();
    await k.join();
    await k.join("tom", "Tom");
    await Promise.all([k.send("ada", "1"), k.send("tom", "1")]);
    const claimed = k.plan().schedule.dishes.filter(({ assigneeUserId }) => assigneeUserId);
    expect(claimed).toHaveLength(1);
    expect(k.replies("tom").at(-1)).toMatch(/already taken.*\nWhich dish/);
    await k.send("tom", "ANY");
    expect(k.plan().schedule.dishes.every(({ assigneeUserId }) => assigneeUserId)).toBe(true);
  });

  it("returns future steps to the host on LEAVE and protects the other dishes and dinner time", async () => {
    const k = kitchen();
    await k.invite();
    await k.join();
    await k.send("ada", "dodo");
    const dinner = k.plan().schedule.eatAt.toMillis();
    await k.send("ada", "skip jollof");
    await k.send("ada", "eat at 9 PM");
    expect(k.replies("ada").at(-1)).toMatch(/Ask the host to change/);
    expect(k.plan().schedule.eatAt.toMillis()).toBe(dinner);
    expect(k.plan().schedule.steps.every(({ status }) => status === "pending")).toBe(true);
    await k.send("host", "OK");
    await k.send("ada", "LEAVE");
    expect(k.replies("ada").at(-1)).toBe("You've left this dinner. The host will get the remaining steps.");
    expect(k.replies("host").at(-1)).toBe("Ada left. You're back on Dodo.");
    expect(k.pending().every(({ chatId }) => chatId === "host")).toBe(true);
    expect(k.pending().some(({ body }) => body.includes("Dodo:"))).toBe(true);
    await k.send("host", "STOP");
    expect(k.pending()).toHaveLength(0);
  });

  it("rejects wrong or expired codes and caps unclaimed helper slots at four", async () => {
    const k = kitchen();
    const code = await k.invite("dodo, eat at 7 PM tomorrow");
    await k.send("stranger", "JOIN BAD123");
    expect(k.replies("stranger").at(-1)).toMatch(/doesn't work or has expired/);
    for (const name of ["Ada", "Ben", "Chi", "Dina"]) await k.join(name, name);
    await k.send("extra", "JOIN " + code);
    expect(k.replies("extra").at(-1)).toMatch(/already has four helpers/);
    await k.advance(DateTime.fromISO("2026-12-26T10:00", { zone: "Africa/Lagos" }));
    await k.send("extra", "JOIN " + code);
    expect(k.replies("extra").at(-1)).toMatch(/expired/);
    await k.send("host", "HELPER");
    expect(k.plan().joinCode).not.toBe(code);
  });

  it("keeps the browser helper handoff on the same working flow", async () => {
    const messages = await previewHelperHandoff();
    expect(messages.some(({ chat, text }) => chat === "helper" && text.startsWith("4:55 PM · Jollof rice:"))).toBe(true);
    expect(messages.some(({ chat, text }) => chat === "host" && text.startsWith("Ada finished:"))).toBe(true);
    expect(messages.some(({ chat, text }) => chat === "host" && text.startsWith("Ada joined and took Jollof rice."))).toBe(true);
  });
});
