import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { DateTime } from "luxon";
import { z } from "zod";
import { contactIdentity } from "../engine/contacts.ts";
import { redactHandles } from "../engine/language.ts";
import { DRY_RUN_CHAT_PREFIX } from "../linq/inbound.ts";
import type { InboundPayload, InboundStore } from "../linq/inbound.ts";
import { verifyWebhookSignature } from "../linq/signature.ts";
import { LINQ_WEBHOOK_PATH } from "../linq/subscription.ts";

const id = z.string().min(1).max(128);
const timestamp = z.iso.datetime({ offset: true });
const part = z.object({ type: z.string().min(1), value: z.unknown() })
  .refine((part) => part.type !== "text" || typeof part.value === "string");
const envelope = z.object({ event_id: id, event_type: z.string().min(1), created_at: timestamp, data: z.unknown() });
const received = z.object({
  id, direction: z.enum(["inbound", "outbound"]),
  chat: z.object({ id, is_group: z.boolean() }),
  sender_handle: z.object({ handle: z.string().min(1).max(320), is_me: z.boolean().nullish() }),
  parts: z.array(part).max(100),
  service: z.enum(["iMessage", "SMS", "RCS"]),
  sent_at: timestamp.nullish(),
});
const delivered = z.object({ id, chat: z.object({ id }), direction: z.enum(["inbound", "outbound"]) });
const failed = z.object({ message_id: id.nullish(), chat_id: id, code: z.int(), failed_at: timestamp });

export function webhookRoutes(options: {
  verify: boolean;
  secret?: string;
  hashSalt?: string;
  testerHashes: readonly string[];
  defaultTz: string;
  dryRun: boolean;
  inbox?: Pick<InboundStore, "enqueue">;
  kick: () => void;
  telemetry: (sender: string, tester: boolean) => void;
  now: () => DateTime;
}) {
  const app = new Hono();
  app.post(LINQ_WEBHOOK_PATH, bodyLimit({ maxSize: 256 * 1024 }), async (context) => {
    if (options.verify && !options.secret) return context.body(null, 503);
    const now = options.now();
    let raw: Uint8Array;
    let body: unknown;
    try {
      raw = new Uint8Array(await context.req.arrayBuffer());
      if (options.verify && !verifyWebhookSignature(raw, context.req.raw.headers, options.secret!, now.toSeconds())) {
        return context.body(null, 401);
      }
      body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
    } catch {
      return context.body(null, 400);
    }

    const event = envelope.safeParse(body);
    if (!event.success) return context.body(null, 400);
    const { event_id, event_type, data } = event.data;
    let payload: InboundPayload | null = null;
    let telemetry: { handle: string; tester: boolean } | undefined;

    if (event_type === "message.received") {
      const message = received.safeParse(data);
      if (!message.success) return context.body(null, 400);
      const { direction, sender_handle, parts, chat, service } = message.data;
      if (direction === "inbound" && sender_handle.is_me === false) {
        const incoming = parts.flatMap((part) => part.type === "text" && typeof part.value === "string" ? [part.value] : []).join("\n");
        if (incoming.trim()) {
          if (!options.hashSalt) return context.body(null, 503);
          const identity = contactIdentity({
            handle: sender_handle.handle, chatId: options.dryRun ? DRY_RUN_CHAT_PREFIX + chat.id : chat.id,
            service, salt: options.dryRun ? `${options.hashSalt}:dry-run` : options.hashSalt,
            testerHashes: options.testerHashes, defaultTz: options.defaultTz,
          });
          telemetry = { handle: sender_handle.handle, tester: options.dryRun || identity.isTester };
          const text = redactHandles(incoming.split(sender_handle.handle).join(""));
          if (!chat.is_group && text) {
            payload = { kind: "text", identity: { ...identity, isTester: telemetry.tester }, text };
          }
        }
      }
    } else if (event_type === "message.delivered") {
      const message = delivered.safeParse(data);
      if (!message.success) return context.body(null, 400);
      if (message.data.direction === "outbound") {
        payload = { kind: "delivery", messageId: message.data.id, status: "delivered" };
      }
    } else if (event_type === "message.failed") {
      const message = failed.safeParse(data);
      if (!message.success) return context.body(null, 400);
      if (message.data.message_id) {
        payload = { kind: "delivery", messageId: message.data.message_id, status: "failed", code: message.data.code };
      }
    } else return context.body(null, 200);

    if (!options.inbox) return context.body(null, 503);
    try {
      if (await options.inbox.enqueue(event_id, payload, now)) {
        if (telemetry && !telemetry.tester) {
          const { handle, tester } = telemetry;
          setImmediate(() => { void Promise.resolve().then(() => options.telemetry(handle, tester)).catch(() => undefined); });
        }
        if (payload) setImmediate(options.kick);
      }
      return context.body(null, 200);
    } catch {
      console.error("Inbound event could not be queued");
      return context.body(null, 503);
    }
  });
  return app;
}
