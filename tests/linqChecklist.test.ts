import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { describe, expect, it, vi } from "vitest";
import { readPublicTurns } from "../src/db/turns.ts";
import type { PublicTurn } from "../src/db/turns.ts";
import { linqChecklistRoutes } from "../src/http/linqChecklist.ts";

const healthy = async () => undefined;
const empty = async () => [];

function postBrain(app: ReturnType<typeof linqChecklistRoutes>, body: unknown) {
  return app.request("/api/brain", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

describe("public Linq checklist routes", () => {
  it("uses the same readiness check for both health URLs", async () => {
    const checkHealth = vi.fn(healthy).mockRejectedValueOnce(new Error("Private database error"));
    const app = linqChecklistRoutes({ checkHealth, readTurns: empty });
    const unavailable = await app.request("/api/health");
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ status: "unavailable" });
    for (const path of ["/healthz", "/api/health"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });
    }
    expect(checkHealth).toHaveBeenCalledTimes(3);
  });

  it("allows only five turn directions and statuses through the response", async () => {
    const row = { direction: "inbound", status: "processed", body: "private text", chatId: "private-chat" } as const;
    const app = linqChecklistRoutes({ checkHealth: healthy, readTurns: async () => Array<PublicTurn>(6).fill(row) });
    const response = await app.request("/api/turns");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      source: "live", count: 5, turns: Array(5).fill({ direction: "inbound", status: "processed" }),
    });
  });

  it("runs the local planner and returns counts without echoing the request", async () => {
    const app = linqChecklistRoutes({ checkHealth: healthy, readTurns: empty });
    const sample = await postBrain(app, {});
    expect(sample.status).toBe(200);
    expect(await sample.json()).toMatchObject({ status: "ok", mode: "preview", dishCount: 2 });
    const response = await postBrain(app, { message: "dodo at 7 PM, cook@example.test / +12025550147" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "ok", mode: "preview", dishCount: 1, stepCount: 2, ovenBlockCount: 0,
    });
  });

  it("rejects invalid and oversized requests without returning user input", async () => {
    const app = linqChecklistRoutes({ checkHealth: healthy, readTurns: empty });
    const unplannable = await postBrain(app, { message: "cook@example.test" });
    expect(unplannable.status).toBe(422);
    expect(await unplannable.json()).toEqual({ error: "menu_or_time_required" });
    expect((await postBrain(app, { message: ["dodo"] })).status).toBe(400);
    expect((await postBrain(app, { message: "x".repeat(4096) })).status).toBe(413);
  });
});

const databaseUrl = process.env.CUE_TEST_DATABASE_URL;
it.skipIf(!databaseUrl)("reads only the five newest real iMessage directions and statuses from PostgreSQL", async () => {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(`
      create temp table inbound_events (received_at timestamptz, live_imessage boolean, processed boolean, payload jsonb);
      create temp table outbox (sent_at timestamptz, status text, service text, delivery_status text, chat_id text, body text);
      insert into inbound_events values
        ('2026-12-18T09:07Z', true, false, '{}'),
        ('2026-12-18T09:04Z', true, true, '{"text":"private"}'),
        ('2026-12-18T09:03Z', false, true, '{}'),
        ('2026-12-18T09:01Z', true, true, '{}');
      insert into outbox values
        ('2026-12-18T09:10Z', 'sent', 'iMessage', 'delivered', 'dry-run:chat', 'private'),
        ('2026-12-18T09:09Z', 'sent', 'SMS', 'delivered', 'private', 'private'),
        ('2026-12-18T09:08Z', 'failed', 'iMessage', 'failed', 'private', 'private'),
        ('2026-12-18T09:06Z', 'sent', 'iMessage', 'delivered', 'private', 'private'),
        ('2026-12-18T09:05Z', 'sent', 'iMessage', 'failed', 'private', 'private'),
        ('2026-12-18T09:02Z', 'sent', 'iMessage', null, 'private', 'private'),
        ('2026-12-18T09:00Z', 'sent', 'iMessage', null, 'private', 'private');
    `);
    expect(await readPublicTurns(drizzle(client))).toEqual([
      { direction: "outbound", status: "delivered" },
      { direction: "outbound", status: "failed" },
      { direction: "inbound", status: "processed" },
      { direction: "outbound", status: "accepted" },
      { direction: "inbound", status: "processed" },
    ]);
  } finally {
    await client.end();
  }
});
