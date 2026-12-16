import type { DateTime } from "luxon";
import type { ContactIdentity } from "../engine/model.ts";

export type Delivery = { kind: "delivery"; messageId: string; status: "delivered" | "failed"; code?: number };
export const DRY_RUN_CHAT_PREFIX = "dry-run:";
export type InboundPayload = { kind: "text"; identity: ContactIdentity; text: string } | Delivery;
export interface InboundEvent { eventId: string; payload: InboundPayload }

export interface InboundStore {
  enqueue(eventId: string, payload: InboundPayload | null, now: DateTime): Promise<boolean>;
  claim(now: DateTime): Promise<InboundEvent[]>;
  settleDelivery(eventId: string, delivery: Delivery, now: DateTime): Promise<void>;
  retry(eventId: string, at: DateTime): Promise<void>;
}

export function createInboundWorker(options: {
  inbox: InboundStore;
  receive: (identity: ContactIdentity, text: string, now: DateTime, eventId: string) => Promise<void>;
  kickOutbox: () => Promise<void>;
  now: () => DateTime;
}) {
  let running: Promise<void> | undefined;
  let requested = false;

  async function run(): Promise<void> {
    do {
      requested = false;
      const rows = await options.inbox.claim(options.now());
      for (const { eventId, payload } of rows) {
        const now = options.now();
        try {
          if (payload.kind === "text") {
            await options.receive(payload.identity, payload.text, now, eventId);
            console.info("Linq inbound text processed");
            void options.kickOutbox().catch(() => console.error("Outbox poll failed"));
          } else {
            await options.inbox.settleDelivery(eventId, payload, now);
            if (payload.status === "delivered") console.info("Linq delivery confirmed");
            else console.warn(`Linq delivery failed (code=${payload.code ?? "unknown"})`);
          }
        } catch {
          console.error("Inbound event processing failed");
          await options.inbox.retry(eventId, now.plus({ seconds: 30 }));
        }
      }
      if (rows.length >= 20) requested = true;
    } while (requested);
  }

  function tick(): Promise<void> {
    requested = true;
    running ??= run().finally(() => { running = undefined; });
    return running;
  }

  function kick(): void {
    void tick().catch(() => console.error("Inbound poll failed"));
  }

  return {
    tick, kick,
    async idle() { await running; },
    start() {
      const interval = setInterval(kick, 15000);
      kick();
      return () => clearInterval(interval);
    },
  };
}
