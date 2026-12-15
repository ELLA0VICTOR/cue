import { DateTime } from "luxon";
import { describe, expect, it, vi } from "vitest";
import { MemoryStore } from "../src/db/memory.ts";
import type { Notice } from "../src/engine/model.ts";
import { LinqSendError } from "../src/linq/client.ts";
import { createScheduler } from "../src/scheduler/loop.ts";

function queue(softLimit?: number) {
  let now = DateTime.utc(2026, 12, 25, 9, 0);
  const store = new MemoryStore();
  const send = vi.fn().mockResolvedValue({ messageId: "linq-message" });
  const log = vi.fn();
  const scheduler = createScheduler({ store, client: { send }, now: () => now, softLimit, log });
  const advance = (minutes: number) => { now = now.plus({ minutes }); };
  function add(id: string, minutes: number, kind: Notice["kind"] = "step") {
    const notice: Notice = {
      id, userId: "member", planId: "dinner", chatId: "chat", service: "iMessage", kind,
      body: `Step ${id}`, stepIds: [`step-${id}`], sendAt: now.plus({ minutes }), practice: false,
      status: "pending", attempts: 0, nudged: false,
    };
    store.outbox.set(id, notice);
    return notice;
  }
  return { store, scheduler, send, advance, add, log };
}

describe("outbox scheduler", () => {
  it("only sends due rows, once, with the outbox ID as the idempotency key", async () => {
    const { scheduler, send, advance, add } = queue();
    const row = add("one", 1);
    await scheduler.tick();
    expect(send).not.toHaveBeenCalled();
    advance(1);
    await Promise.all([scheduler.tick(), scheduler.tick()]);
    expect(send).toHaveBeenCalledExactlyOnceWith({ chatId: "chat", body: "Step one", idempotencyKey: "one" });
    expect(row).toMatchObject({ status: "sent", linqMessageId: "linq-message" });
  });

  it("honors Retry-After and reuses the idempotency key without consuming an attempt", async () => {
    const { scheduler, send, advance, add } = queue();
    const row = add("one", 0);
    const initial = row.sendAt;
    send.mockRejectedValueOnce(new LinqSendError(429, 120000));
    await scheduler.tick();
    expect(row.status).toBe("pending");
    expect(row.attempts).toBe(0);
    expect(row.sendAt.diff(initial, "minutes").minutes).toBe(2);
    advance(1);
    await scheduler.tick();
    expect(send).toHaveBeenCalledTimes(1);
    advance(1);
    await scheduler.tick();
    expect(send.mock.calls.map(([input]) => input.idempotencyKey)).toEqual(["one", "one"]);
    expect(row.status).toBe("sent");
  });

  it("combines stale and other due reminders in one persisted catch-up", async () => {
    const { scheduler, send, add, store } = queue();
    add("one", -12);
    add("two", -10);
    add("three", -1);
    add("future", 10);
    await scheduler.tick();
    expect(send).toHaveBeenCalledExactlyOnceWith({
      chatId: "chat", idempotencyKey: "one",
      body: "Sorry, I was offline for a bit. You should now be on: Step three",
    });
    expect(store.outbox.get("one")?.stepIds.sort()).toEqual(["step-one", "step-three", "step-two"]);
    expect(store.outbox.get("two")?.status).toBe("cancelled");
    expect(store.outbox.get("future")?.status).toBe("pending");
  });

  it("keeps essential messages and drops optional copy at the send soft limit", async () => {
    const { scheduler, send, add, log } = queue(1);
    add("first", 0, "reply");
    await scheduler.tick();
    const end = add("dinner", 0, "complete");
    end.optionalSuffix = " Optional photo line";
    await scheduler.tick();
    expect(send.mock.calls.map(([message]) => message.body)).toEqual(["Step first", "Step dinner"]);
    expect(log).toHaveBeenCalledExactlyOnceWith("Outbound send soft limit reached");
  });
});
