import { serve } from "@hono/node-server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Hono } from "hono";
import { DateTime } from "luxon";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { parseConfig } from "./config.ts";
import { createPostgresInbox } from "./db/inbound.ts";
import { runDatabaseWorker } from "./db/locks.ts";
import { createPostgresStore } from "./db/queries.ts";
import { createEngine } from "./engine/router.ts";
import { createLanguageService } from "./engine/language.ts";
import { landingRoutes, zeroStats } from "./http/landing.ts";
import { webhookRoutes } from "./http/webhook.ts";
import { dryRunLinq, fetchLinq } from "./linq/client.ts";
import type { LinqClient } from "./linq/client.ts";
import { createInboundWorker, DRY_RUN_CHAT_PREFIX } from "./linq/inbound.ts";
import { createScheduler } from "./scheduler/loop.ts";
import { createLeaderboard } from "./stats/leaderboard.ts";
import { createTelemetry } from "./stats/telemetry.ts";

const config = parseConfig(process.env);
const app = new Hono();
const now = () => DateTime.utc();
const dryRun = config.LINQ_DRY_RUN || !config.LINQ_API_KEY;
const dryClient = dryRunLinq((body) => console.log(`Dry-run Linq: ${body}`));
const liveClient = dryRun ? undefined : fetchLinq(config.LINQ_API_KEY!);
const client: LinqClient = liveClient ? {
  send: (input) => input.chatId.startsWith(DRY_RUN_CHAT_PREFIX) ? dryClient.send(input) : liveClient.send(input),
  async startTyping(chatId) {
    if (!chatId.startsWith(DRY_RUN_CHAT_PREFIX)) await liveClient.startTyping?.(chatId);
  },
  async stopTyping(chatId) {
    if (!chatId.startsWith(DRY_RUN_CHAT_PREFIX)) await liveClient.stopTyping?.(chatId);
  },
} : dryClient;

const pool = config.DATABASE_URL
  ? new pg.Pool({ connectionString: config.DATABASE_URL, connectionTimeoutMillis: 3000 })
  : undefined;
pool?.on("error", () => console.error("PostgreSQL connection failed"));
app.get("/healthz", async (context) => {
  try {
    await pool?.query("select 1");
    return context.json({ status: "ok" });
  } catch {
    return context.json({ status: "unavailable" }, 503);
  }
});
const db = pool ? drizzle(pool) : undefined;
const store = db ? createPostgresStore(db) : undefined;
const inbox = db ? createPostgresInbox(db) : undefined;
const scheduler = store ? createScheduler({ store, client, now, softLimit: config.SEND_SOFT_LIMIT }) : undefined;
const language = createLanguageService({
  baseUrl: config.LLM_BASE_URL, apiKey: config.LLM_API_KEY, model: config.LLM_MODEL,
});
const inbound = inbox && store && scheduler ? createInboundWorker({
  inbox, receive: createEngine(store, language).receive, now, kickOutbox: scheduler.tick,
}) : undefined;
const telemetry = createTelemetry({ projectId: config.MS_PROJECT_ID, ingestKey: config.MS_INGEST_KEY, dryRun });
const board = createLeaderboard(config.MS_PROJECT_SLUG);
const [template, css, javascript, openGraph, changelog] = await Promise.all([
  readFile("public/index.html", "utf8"), readFile("public/styles.css", "utf8"),
  readFile("public/counters.js", "utf8"), readFile("public/og.png"), readFile("CHANGELOG.md", "utf8"),
]);
app.route("/", landingRoutes({
  assets: { template, css, javascript, openGraph: new Uint8Array(openGraph), changelog },
  phone: config.LINQ_PHONE_NUMBER, publicBaseUrl: config.PUBLIC_BASE_URL, slug: config.MS_PROJECT_SLUG,
  stats: () => store?.stats(config.TESTER_HANDLE_HASHES, now()) ?? Promise.resolve(zeroStats()), official: board.get,
}));
let kickInbound: (() => void) | undefined;
app.route("/", webhookRoutes({
  inbox, verify: config.LINQ_VERIFY_SIGNATURES, secret: config.LINQ_WEBHOOK_SECRET,
  hashSalt: config.HASH_SALT, testerHashes: config.TESTER_HANDLE_HASHES, defaultTz: config.DEFAULT_TZ,
  dryRun, kick: () => kickInbound?.(), telemetry, now,
}));
const stopWorkers = pool && scheduler && inbound ? runDatabaseWorker(pool, () => {
  const stopOutbox = scheduler.start();
  const stopInbound = inbound.start();
  kickInbound = inbound.kick;
  console.log(`Cue scheduler started (dry-run=${dryRun})`);
  return async () => {
    kickInbound = undefined;
    stopInbound();
    stopOutbox();
    await inbound.idle().catch(() => undefined);
    await scheduler.idle().catch(() => undefined);
  };
}) : undefined;
const stopBoard = board.start();
const server = serve({ fetch: app.fetch, hostname: config.BIND_HOST, port: config.PORT });
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  stopBoard();
  const closed = new Promise<void>((resolve) => server.close(() => resolve()));
  void Promise.all([closed, stopWorkers?.()]).then(() => pool?.end());
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
