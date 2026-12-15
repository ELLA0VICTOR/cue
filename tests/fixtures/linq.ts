import { createHmac } from "node:crypto";
import { DateTime } from "luxon";

export const now = DateTime.fromISO("2026-12-25T09:00:00Z");
export const sender = "cook@example.test";
export const salt = "test-only-handle-salt-for-cue-hashes";
export const secret = `whsec_${Buffer.from("fixed test key for Linq fixtures").toString("base64")}`;
export const chatId = "15e1f130-4c99-4420-90bf-10b5a5f07ea0";

export function sign(raw: string | Uint8Array, at = now.toSeconds(), signingSecret = secret, id = "fixture-header-id"): Headers {
  const key = Buffer.from(signingSecret.slice(6), "base64");
  const digest = createHmac("sha256", key).update(`${id}.${at}.`).update(raw).digest("base64");
  return new Headers({
    "content-type": "application/json",
    "webhook-id": id, "webhook-timestamp": String(at), "webhook-signature": `v1,${digest}`,
  });
}

export function inbound(options: {
  eventId?: string; text?: string; isMe?: boolean; direction?: "inbound" | "outbound"; isGroup?: boolean;
} = {}) {
  return JSON.stringify({
    event_id: options.eventId ?? "10779dfc-bdd9-4c8a-99a6-ee65f8ea068b",
    event_type: "message.received", webhook_version: "2026-02-03", created_at: now.toISO(),
    data: {
      id: "2b84a151-cbb2-4dcd-b875-e56c8c09862f", chat: { id: chatId, is_group: options.isGroup ?? false },
      direction: options.direction ?? "inbound", sender_handle: { handle: sender, is_me: options.isMe ?? false },
      parts: [{ type: "text", value: options.text ?? "hi" }], service: "iMessage", sent_at: now.toISO(),
    },
  });
}
