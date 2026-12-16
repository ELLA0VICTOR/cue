import { describe, expect, it } from "vitest";
import { createWebPractice } from "../src/web/practiceSession.ts";
import { copy } from "../src/engine/copy.ts";

describe("web practice conversation", () => {
  it("uses the shared confirmation, reminders, DONE and LATE replies all the way to dinner", async () => {
    const chat = await createWebPractice();
    expect(chat.read()).toMatchObject({ approve: true, done: false, late: false, status: "draft" });
    expect(chat.read().messages.at(-1)?.body).toContain("Here's your plan for 7:00 PM");
    await chat.advance(60_000);
    expect(chat.read().messages).toHaveLength(2);

    await chat.send("OK");
    expect(chat.read().messages.at(-1)?.body).toContain("First text at");
    await chat.advance(20_000);
    expect(chat.read().done).toBe(true);
    expect(chat.read().messages.at(-1)?.body).toContain("Plan time");
    await chat.send("DONE");
    await chat.advance(20_000);
    const before = chat.read();
    expect(before.messages.at(-1)?.body).toBe(copy.doneAhead("Jollof rice", "wash the rice until the water runs clear"));
    const times = new Map(before.schedule.steps.map((step) =>
      [step.id, { start: step.startsAt.toMillis(), status: step.status }]));
    await chat.send("LATE 20");
    const shifted = chat.read();
    expect(shifted.undo).toBe(true);
    expect(shifted.schedule.eatAt.toFormat("h:mm a")).toBe("7:20 PM");
    expect(shifted.schedule.steps.some(({ id, startsAt }) => startsAt.toMillis() !== times.get(id)!.start)).toBe(true);
    for (const step of shifted.schedule.steps) {
      const prior = times.get(step.id)!;
      expect(step.startsAt.toMillis() - prior.start).toBe(prior.status === "pending" ? 20 * 60_000 : 0);
    }
    await chat.advance(20_000);
    expect(chat.read().messages.at(-1)?.body).toContain(copy.late(20, "7:20 PM"));
    await chat.advance(20 * 60_000);
    expect(chat.read().status).toBe("done");
    expect(chat.read().messages.at(-1)?.body).toBe(copy.practiceDone);
    expect(chat.read().messages.filter(({ side }) => side === "cue")).toHaveLength(6);
  });

  it("undoes a delay in the whole preview, including the timeline and queued messages", async () => {
    const chat = await createWebPractice();
    await chat.send("OK");
    await chat.advance(20_000);
    const before = chat.read();
    await chat.send("LATE 20");
    await chat.advance(20_000);
    expect(chat.read().messages.at(-1)?.body).toContain("7:20 PM");
    chat.undo();
    const restored = chat.read();
    expect(restored.undo).toBe(false);
    expect(restored.messages).toEqual(before.messages);
    expect(restored.time).toEqual(before.time);
    expect(restored.schedule).toEqual(before.schedule);
    await chat.advance(20 * 60_000);
    expect(chat.read().messages.some(({ body }) => body.includes("7:20 PM"))).toBe(false);
    expect(chat.read().messages.at(-1)?.body).toBe(copy.practiceDone);
  });

  it("isolates the schedule and replies in separate browser sessions", async () => {
    const first = await createWebPractice();
    const second = await createWebPractice();
    await first.send("OK");
    await first.send("LATE 20");
    expect(first.read().schedule.eatAt.toFormat("h:mm a")).toBe("7:20 PM");
    expect(second.read().schedule.eatAt.toFormat("h:mm a")).toBe("7:00 PM");
    expect(second.read().approve).toBe(true);
    expect(second.read().messages).toHaveLength(2);
  });
});
