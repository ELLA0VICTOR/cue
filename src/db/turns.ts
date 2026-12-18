import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DRY_RUN_CHAT_PREFIX } from "../linq/inbound.ts";
import { inboundEvents, outbox } from "./schema.ts";

export type PublicTurn =
  | { direction: "inbound"; status: "processed" }
  | { direction: "outbound"; status: "accepted" | "delivered" | "failed" };

export async function readPublicTurns(db: NodePgDatabase): Promise<PublicTurn[]> {
  const { rows } = await db.execute<PublicTurn>(sql`
    select direction, status
    from (
      (select 'inbound' as direction, 'processed' as status, ${inboundEvents.receivedAt} as occurred_at
       from ${inboundEvents}
       where ${inboundEvents.liveImessage} and ${inboundEvents.processed}
       order by occurred_at desc limit 5)
      union all
      (select 'outbound' as direction,
        case when ${outbox.deliveryStatus} = 'delivered' then 'delivered'
             when ${outbox.deliveryStatus} = 'failed' then 'failed' else 'accepted' end as status,
        ${outbox.sentAt} as occurred_at
       from ${outbox}
       where ${outbox.status} = 'sent' and ${outbox.sentAt} is not null
         and ${outbox.service} = 'iMessage' and ${outbox.chatId} not like ${DRY_RUN_CHAT_PREFIX + "%"}
       order by occurred_at desc limit 5)
    ) recent
    order by occurred_at desc, direction desc
    limit 5
  `);
  return rows;
}
