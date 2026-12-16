import { describe, expect, it, vi } from "vitest";
import { fetchLinq, LINQ_API_BASE } from "../src/linq/client.ts";
import { subscribeLinq } from "../src/linq/subscription.ts";
import { secret } from "./fixtures/linq.ts";

describe("Linq API", () => {
  it("sends one text part with a nested idempotency key and supports typing", async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ chat_id: "chat", message: { id: "message" } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = fetchLinq("test-key", request);
    await client.startTyping?.("chat");
    expect(await client.send({ chatId: "chat", body: "Line one\nLine two", idempotencyKey: "outbox-id" })).toEqual({ messageId: "message" });
    await client.stopTyping?.("chat");
    expect(request.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      [`${LINQ_API_BASE}/chats/chat/typing`, "POST"],
      [`${LINQ_API_BASE}/chats/chat/messages`, "POST"],
      [`${LINQ_API_BASE}/chats/chat/typing`, "DELETE"],
    ]);
    const send = request.mock.calls[1]?.[1];
    expect(send?.headers).toMatchObject({ Authorization: "Bearer test-key" });
    expect(JSON.parse(String(send?.body))).toEqual({
      message: { parts: [{ type: "text", value: "Line one\nLine two" }], idempotency_key: "outbox-id" },
    });
  });

  it("uses Retry-After from the response header before the response body", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json(
      { error: { retry_after: 90 } }, { status: 429, headers: { "Retry-After": "45" } },
    ));
    await expect(fetchLinq("test-key", request).send({ chatId: "chat", body: "hi", idempotencyKey: "outbox-id" }))
      .rejects.toMatchObject({ status: 429, retryAfterMs: 45000 });
  });

  it("reports a sandbox recipient denial without logging the provider's response text", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json(
        { error: { code: 2008, message: "recipient address from the provider" } }, { status: 403 },
      ));
      await expect(fetchLinq("test-key", request).send({ chatId: "chat", body: "hi", idempotencyKey: "outbox-id" }))
        .rejects.toMatchObject({ status: 403 });
      expect(warn.mock.calls).toEqual([["Linq sandbox rejected the recipient (code=2008)"]]);
    } finally {
      warn.mockRestore();
    }
  });

  it("creates the three-event versioned subscription and reads the returned secret", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id: "subscription", signing_secret: secret }));
    await expect(subscribeLinq("test-key", "https://cue.example.test/", undefined, request))
      .resolves.toEqual({ id: "subscription", signing_secret: secret });
    expect(request.mock.calls[0]?.[0]).toBe(`${LINQ_API_BASE}/webhook-subscriptions`);
    expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body))).toEqual({
      target_url: "https://cue.example.test/webhooks/linq?version=2026-02-03",
      subscribed_events: ["message.received", "message.delivered", "message.failed"],
    });
  });
});
