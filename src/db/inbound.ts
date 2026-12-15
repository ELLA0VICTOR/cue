import { and, asc, eq, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { InboundStore } from "../linq/inbound.ts";
import { inboundEvents, outbox } from "./schema.ts";

export function createPostgresInbox(db: NodePgDatabase): InboundStore {
  return {
    async enqueue(eventId, payload, now) {
      const rows = await db.insert(inboundEvents).values({
        eventId, payload, processed: payload === null, availableAt: now.toJSDate(), receivedAt: now.toJSDate(),
      }).onConflictDoNothing({ target: inboundEvents.eventId }).returning({ id: inboundEvents.eventId });
      return rows.length > 0;
    },
    async claim(now) {
      return db.transaction(async (tx) => {
        const rows = await tx.select({ eventId: inboundEvents.eventId, payload: inboundEvents.payload })
          .from(inboundEvents).where(and(eq(inboundEvents.processed, false), isNotNull(inboundEvents.payload),
            lte(inboundEvents.availableAt, now.toJSDate())))
          .orderBy(asc(inboundEvents.availableAt), asc(inboundEvents.receivedAt)).limit(20).for("update", { skipLocked: true });
        if (rows.length) {
          await tx.update(inboundEvents).set({ availableAt: now.plus({ minutes: 2 }).toJSDate() })
            .where(inArray(inboundEvents.eventId, rows.map(({ eventId }) => eventId)));
        }
        return rows.flatMap(({ eventId, payload }) => payload ? [{ eventId, payload }] : []);
      });
    },
    async settleDelivery(eventId, delivery, now) {
      await db.transaction(async (tx) => {
        const [event] = await tx.select({ receivedAt: inboundEvents.receivedAt, processed: inboundEvents.processed })
          .from(inboundEvents).where(eq(inboundEvents.eventId, eventId)).for("update");
        if (!event || event.processed) return;
        const [outbound] = await tx.select({ id: outbox.id }).from(outbox)
          .where(eq(outbox.linqMessageId, delivery.messageId)).limit(1);
        if (!outbound && event.receivedAt > now.minus({ minutes: 1 }).toJSDate()) {
          await tx.update(inboundEvents).set({ availableAt: now.plus({ seconds: 15 }).toJSDate() })
            .where(eq(inboundEvents.eventId, eventId));
          return;
        }
        if (outbound) {
          await tx.update(outbox).set({
            deliveryStatus: delivery.status,
            lastError: delivery.status === "failed" ? `Linq delivery failed (${delivery.code ?? "unknown"})` : null,
          }).where(and(eq(outbox.id, outbound.id), delivery.status === "failed"
            ? or(isNull(outbox.deliveryStatus), eq(outbox.deliveryStatus, "failed")) : undefined));
        }
        await tx.update(inboundEvents).set({ processed: true, payload: null }).where(eq(inboundEvents.eventId, eventId));
      });
    },
    async retry(eventId, at) {
      await db.update(inboundEvents).set({ availableAt: at.toJSDate() })
        .where(and(eq(inboundEvents.eventId, eventId), eq(inboundEvents.processed, false)));
    },
  };
}
