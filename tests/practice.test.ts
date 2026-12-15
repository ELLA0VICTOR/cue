import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "../src/db/memory.ts";
import { copy } from "../src/engine/copy.ts";
import { createLanguageService } from "../src/engine/language.ts";
import type { ContactIdentity } from "../src/engine/model.ts";
import { createEngine } from "../src/engine/router.ts";
import { dryRunLinq } from "../src/linq/client.ts";
import { createScheduler } from "../src/scheduler/loop.ts";

const start = DateTime.fromISO("2026-12-25T09:00:00", { zone: "Africa/Lagos" });
const identity: ContactIdentity = {
  handleHash: "example-hash", chatId: "terminal", tz: "Africa/Lagos", zoneKnown: true,
  clock: "24h", service: "iMessage", countryCode: "234", isTester: false,
};

function setup(contact = identity) {
  let now: DateTime = start;
  const store = new MemoryStore();
  const sends: { body: string; time: DateTime }[] = [];
  const engine = createEngine(store, createLanguageService());
  const scheduler = createScheduler({
    store, now: () => now,
    client: dryRunLinq((body) => sends.push({ body, time: now })),
  });
  return {
    store, sends,
    async text(text: string) {
      await engine.receive(contact, text, now);
      await scheduler.tick();
    },
    async advance(target: DateTime) {
      for (;;) {
        const next = store.rows().find((row) => row.status === "pending" && row.sendAt <= target);
        if (!next) break;
        if (next.sendAt > now) now = next.sendAt;
        await scheduler.tick();
      }
      now = target;
    },
  };
}

describe("the simulator's engine and scheduler", () => {
  it.each([false, true])("finishes demo within nine minutes, spaced at 20 s and capped at six texts (late: %s)", async (late) => {
    const sim = setup();
    await sim.text("hi");
    expect(sim.sends[0]?.body).toBe(copy.greeting);
    await sim.text("demo");
    if (late) {
      await sim.advance(start.plus({ minutes: 2 }));
      await sim.text("late 20");
    }
    await sim.advance(start.plus({ minutes: 9 }));
    const run = sim.sends.slice(1);
    expect(run[0]?.body).toMatch(/\[Practice · 1 min = \d+ min of cooking\]\nPlan time/);
    expect(run.at(-1)?.body).toBe(copy.practiceDone);
    expect(run.at(-1)?.time.diff(start, "minutes").minutes).toBeLessThanOrEqual(9);
    expect(run.length).toBeLessThanOrEqual(6);
    for (const [index, entry] of run.entries()) {
      const prior = run[index - 1];
      if (prior) expect(entry.time.diff(prior.time, "seconds").seconds).toBeGreaterThanOrEqual(20);
    }
    expect(run.some(({ body }) => body.includes("add the rice"))).toBe(true);
    if (late) expect(run.some(({ body }) => body.startsWith("Moved everything back 20 min."))).toBe(true);
    expect(sim.store.contacts.get(identity.handleHash)?.state).toBe("DONE");
  });

  it("confirms a real dinner, handles DONE/NEXT/PLAN, and cancels pending reminders with STOP", async () => {
    const sim = setup();
    await sim.text("jollof and dodo, eat at 7");
    expect(sim.sends.at(-1)?.body).toContain("Here's your plan for 19:00");
    expect(sim.sends.at(-1)?.body).not.toContain("http");
    await sim.text("ok");
    expect(sim.sends.at(-1)?.body).toContain("You're on. First text at 16:55.");
    await sim.advance(start.set({ hour: 16, minute: 55 }));
    await sim.text("done");
    expect(sim.sends.at(-1)?.body).toMatch(/^✅ (Nice|You're ahead)/);
    await sim.text("next");
    expect(sim.sends.at(-1)?.body).toContain("Next at 17:10");
    await sim.text("plan");
    expect(sim.sends.at(-1)?.body).toContain("17:10 Jollof");
    await sim.text("STOP");
    expect(sim.sends.at(-1)?.body).toBe(copy.stop);
    await sim.advance(start.plus({ days: 1 }));
    expect(sim.sends.at(-1)?.body).toBe(copy.stop);
  });

  it("asks a contact in a multi-zone country once and uses the city and their clock", async () => {
    const sim = setup({ ...identity, countryCode: "1", zoneKnown: false, clock: "12h" });
    await sim.text("jollof at 7");
    expect(sim.sends.at(-1)?.body).toBe(copy.askCity);
    await sim.text("New York");
    expect(sim.sends.at(-1)?.body).toContain("Here's your plan for 7:00 PM");
    expect(sim.sends.at(-1)?.body).toContain("Times are for New York.");
    await sim.text("delete");
    expect(sim.sends.at(-1)?.body).toBe(copy.deleted);
    expect(sim.store.contacts.size).toBe(0);
    expect(sim.store.outbox.size).toBe(0);
  });

  it("keeps serving corrections when the cook changes the draft's dinner time", async () => {
    const sim = setup();
    await sim.text("jollof for 30, chicken, moi moi, dodo. eat at 7");
    await sim.text("chicken for 14");
    expect(sim.sends.at(-1)?.body).toContain("Chicken (14)");
    await sim.text("eat at 8");
    expect(sim.sends.at(-1)?.body).toContain("Here's your plan for 20:00");
    expect(sim.sends.at(-1)?.body).toContain("Jollof rice (30), Chicken (14), Moi moi (30), Dodo (30)");
  });

  it("acknowledges starting the 12:55 soak without advancing the 14:25 peel or other reminders", async () => {
    const sim = setup();
    await sim.text("jollof for 30, chicken, moi moi, dodo. eat at 7");
    await sim.text("ok");
    await sim.advance(start.set({ hour: 12, minute: 55 }));
    expect(sim.sends.at(-1)?.body).toContain("Reply DONE when you've started this step");
    const pending = () => sim.store.rows().filter((row) => row.kind === "step" && row.status === "pending")
      .map((row) => [row.id, row.sendAt.toMillis()]);
    const before = pending();
    await sim.text("done");
    expect(sim.sends.at(-1)?.body).toBe("Got it, the beans are soaking. Next at 14:25: peel them.");
    expect(pending()).toEqual(before);
    const dinner = [...sim.store.plans.values()][0]!;
    const soak = dinner.schedule.steps.find((step) => step.dishKey === "moi_moi" && step.seq === 1)!;
    expect(soak.status).toBe("sent");
    expect(soak.passiveStartedAt?.toFormat("HH:mm")).toBe("12:55");
    await sim.text("next");
    expect(sim.sends.at(-1)?.body).toBe("Next at 14:25: Moi moi, peel the soaked beans.");
  });
});
