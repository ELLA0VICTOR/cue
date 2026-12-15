import { setImmediate as drain } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";
import { webhookRoutes } from "../src/http/webhook.ts";
import type { InboundPayload } from "../src/linq/inbound.ts";
import { createTelemetry } from "../src/stats/telemetry.ts";
import { hashHandle } from "../src/stats/users.ts";
import { inbound, now, salt, secret, sender, sign } from "./fixtures/linq.ts";

function setup(overrides: Partial<Parameters<typeof webhookRoutes>[0]> = {}) {
  const stored = new Map<string, InboundPayload | null>();
  const kick = vi.fn();
  const telemetry = vi.fn();
  const app = webhookRoutes({
    verify: true, secret, hashSalt: salt, testerHashes: [], defaultTz: "Africa/Lagos", dryRun: false,
    now: () => now, kick, telemetry,
    inbox: {
      async enqueue(id, payload) {
        if (stored.has(id)) return false;
        stored.set(id, payload);
        return true;
      },
    },
    ...overrides,
  });
  const post = (body: string, headers = sign(body)) => app.request("/webhooks/linq", { method: "POST", headers, body });
  return { post, stored, kick, telemetry };
}

describe("Linq webhook", () => {
  it("acknowledges within 100 ms and wakes the worker after responding, with event_id dedupe", async () => {
    const test = setup();
    await test.post(JSON.stringify({ event_id: "warmup", event_type: "unused", created_at: now.toISO(), data: {} }));
    const body = inbound({ text: `hi ${sender}` });
    const acknowledgements: number[] = [];
    for (const delivery of ["first", "duplicate", "second-duplicate"]) {
      const headers = sign(body, now.toSeconds(), secret, delivery);
      const start = performance.now();
      expect((await test.post(body, headers)).status).toBe(200);
      acknowledgements.push(performance.now() - start);
    }
    expect(acknowledgements.sort((a, b) => a - b)[1]).toBeLessThan(100);
    expect(test.kick).not.toHaveBeenCalled();
    await drain();
    expect(test.kick).toHaveBeenCalledTimes(1);
    expect(test.telemetry).toHaveBeenCalledExactlyOnceWith(sender, false);
    const stored = [...test.stored.values()][0];
    expect(stored).toMatchObject({ kind: "text", text: "hi", identity: { handleHash: hashHandle(salt, sender) } });
    expect(JSON.stringify(stored)).not.toContain(sender);
  });

  it("ignores is_me, outbound messages, and excluded testers for telemetry", async () => {
    const test = setup({ testerHashes: [hashHandle(salt, sender)] });
    expect((await test.post(inbound({ isMe: true, eventId: "self" }))).status).toBe(200);
    expect((await test.post(inbound({ direction: "outbound", eventId: "outbound" }))).status).toBe(200);
    expect((await test.post(inbound({ eventId: "tester" }))).status).toBe(200);
    await drain();
    expect(test.kick).toHaveBeenCalledTimes(1);
    expect(test.stored.get("self")).toBeNull();
    expect(test.stored.get("outbound")).toBeNull();
    expect(test.stored.get("tester")).toMatchObject({ identity: { isTester: true } });
    expect(test.telemetry).not.toHaveBeenCalled();
  });

  it("accepts only valid signed JSON and supports the local CLI verification flag", async () => {
    const test = setup();
    const body = inbound();
    expect((await test.post(body + " ", sign(body))).status).toBe(401);
    expect((await test.post("{")).status).toBe(400);
    expect((await test.post("{}")).status).toBe(400);
    expect(test.stored.size).toBe(0);
    expect((await setup({ secret: undefined }).post(body)).status).toBe(503);
    expect((await setup({ verify: false, secret: undefined }).post(body, new Headers())).status).toBe(200);
  });

  it("accepts the different delivered and failed payload shapes", async () => {
    const test = setup();
    const wrap = (event_type: string, data: unknown) => JSON.stringify({ event_type, data, event_id: event_type, created_at: now.toISO() });
    expect((await test.post(wrap("message.delivered", { id: "message", chat: { id: "chat" }, direction: "outbound" }))).status).toBe(200);
    expect((await test.post(wrap("message.failed", { message_id: "message", chat_id: "chat", code: 4001, failed_at: now.toISO() }))).status).toBe(200);
    expect(test.stored.get("message.delivered")).toEqual({ kind: "delivery", messageId: "message", status: "delivered" });
    expect(test.stored.get("message.failed")).toEqual({ kind: "delivery", messageId: "message", status: "failed", code: 4001 });
  });

  it("keeps signed dry-run chats out of live delivery and telemetry", async () => {
    const test = setup({ dryRun: true });
    expect((await test.post(inbound())).status).toBe(200);
    await drain();
    expect(test.telemetry).not.toHaveBeenCalled();
    expect([...test.stored.values()][0]).toMatchObject({ identity: { chatId: expect.stringMatching(/^dry-run:/), isTester: true } });
  });

  it("queues the incoming reply even when the external telemetry request fails", async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error("upstream unavailable"));
    const test = setup({ telemetry: createTelemetry({ projectId: "fixture", ingestKey: "fixture", request }) });
    expect((await test.post(inbound())).status).toBe(200);
    await drain();
    expect(request).toHaveBeenCalledTimes(1);
    expect(test.kick).toHaveBeenCalledTimes(1);
  });
});
