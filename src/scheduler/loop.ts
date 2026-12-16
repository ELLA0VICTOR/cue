import { setTimeout as wait } from "node:timers/promises";
import type { DateTime } from "luxon";
import { copy } from "../engine/copy.ts";
import type { Notice } from "../engine/model.ts";
import { LinqSendError } from "../linq/client.ts";
import type { LinqClient } from "../linq/client.ts";

export interface DeliveryContext {
  deliverable: boolean;
  recent: DateTime[];
  unansweredSteps: number;
  alreadyNudged: boolean;
  sendsTotal: number;
  lastPracticeAt?: DateTime;
}

export type DeliveryResult =
  | { kind: "sent"; at: DateTime; messageId: string; nudged: boolean }
  | { kind: "retry"; at: DateTime; attempts: number; error?: string }
  | { kind: "failed"; attempts: number; error: string };

export interface OutboxStore {
  claimDue(now: DateTime, limit: number): Promise<Notice[]>;
  consolidate(anchor: Notice, catchUp: Notice[], body: string): Promise<Notice | null>;
  deliveryContext(notice: Notice, now: DateTime): Promise<DeliveryContext>;
  settle(notice: Notice, result: DeliveryResult): Promise<void>;
}

export function overdueCatchUps(notices: Notice[], now: DateTime): Notice[][] {
  const chats = new Map<string, Notice[]>();
  for (const notice of notices) {
    if (!notice.userId || notice.kind === "reply") continue;
    const key = `${notice.userId}:${notice.planId}`;
    const rows = chats.get(key) ?? [];
    rows.push(notice);
    chats.set(key, rows);
  }
  return [...chats.values()].filter((rows) => rows.some((row) =>
    row.kind === "step" && row.sendAt < now.minus({ minutes: 10 }),
  ));
}

export function createScheduler(options: {
  store: OutboxStore;
  client: LinqClient;
  now: () => DateTime;
  softLimit?: number;
  log?: (message: string) => void;
}) {
  const { store, client } = options;
  let running: Promise<void> | null = null;
  let pending = false;
  const log = options.log ?? console.warn;

  async function send(notice: Notice): Promise<void> {
    const now = options.now();
    const context = await store.deliveryContext(notice, now);
    if (!context.deliverable) return;
    const afterPracticeGap = context.lastPracticeAt?.plus({ seconds: 20 });
    if (notice.practice && afterPracticeGap && afterPracticeGap > now) {
      await store.settle(notice, { kind: "retry", at: afterPracticeGap, attempts: notice.attempts });
      return;
    }
    if (context.recent.length >= 30) {
      const earliest = Math.min(...context.recent.map((time) => time.toMillis()));
      const delay = Math.max(1000, earliest + 60001 - now.toMillis());
      await store.settle(notice, { kind: "retry", at: now.plus(delay), attempts: notice.attempts });
      return;
    }
    const atBudget = context.sendsTotal >= (options.softLimit ?? 90);
    if (atBudget) log("Outbound send soft limit reached");
    const nudged = notice.kind === "step" && !notice.practice
      && context.unansweredSteps >= 3 && !context.alreadyNudged && !atBudget;
    const body = notice.body + (atBudget ? "" : notice.optionalSuffix ?? "") + (nudged ? `\n${copy.nudge}` : "");
    const typing = notice.kind === "step" && notice.service === "iMessage" && client.startTyping;
    if (typing) {
      await typing.call(client, notice.chatId).catch(() => undefined);
      await wait(1500);
    }
    try {
      if (typing && !(await store.deliveryContext(notice, options.now())).deliverable) return;
      const message = await client.send({ chatId: notice.chatId, body, idempotencyKey: notice.id });
      await store.settle(notice, { kind: "sent", at: options.now(), messageId: message.messageId, nudged });
    } catch (error) {
      const at = options.now();
      if (error instanceof LinqSendError && error.status === 429) {
        await store.settle(notice, {
          kind: "retry", at: at.plus(error.retryAfterMs ?? 60000), attempts: notice.attempts,
          error: error.message,
        });
        return;
      }
      const attempts = notice.attempts + 1;
      const backoff = [30000, 120000, 300000][attempts - 1];
      const detail = error instanceof LinqSendError ? error.message : "Send failed";
      if (backoff !== undefined) {
        await store.settle(notice, { kind: "retry", at: at.plus(backoff), attempts, error: detail });
      } else {
        await store.settle(notice, { kind: "failed", attempts, error: detail });
        log(`Outbound send failed for outbox row ${notice.id}`);
      }
    } finally {
      if (typing) await client.stopTyping?.(notice.chatId).catch(() => undefined);
    }
  }

  async function run(): Promise<void> {
    const now = options.now();
    const claimed = await store.claimDue(now, 20);
    const merged = new Map<string, Notice>();
    const consumed = new Set<string>();
    for (const rows of overdueCatchUps(claimed, now)) {
      const completion = rows.find((row) => row.kind === "complete");
      const latest = rows.findLast((row) => row.kind === "step")!;
      const anchor = completion ?? rows[0]!;
      const body = copy.catchUp(latest.body) + (completion ? `\n${completion.body}` : "");
      const replacement = await store.consolidate(anchor, rows, body);
      if (replacement) {
        merged.set(anchor.id, replacement);
        for (const row of rows) if (row.id !== anchor.id) consumed.add(row.id);
      }
    }
    for (const row of claimed) if (!consumed.has(row.id)) await send(merged.get(row.id) ?? row);
  }

  function tick(): Promise<void> {
    pending = true;
    if (running) return running;
    running = (async () => {
      try {
        while (pending) {
          pending = false;
          await run();
        }
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return {
    tick,
    async idle() { await running; },
    start() {
      const timer = setInterval(() => {
        void tick().catch(() => log("Outbox poll failed"));
      }, 15000);
      return () => clearInterval(timer);
    },
  };
}
