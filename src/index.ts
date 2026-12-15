import { serve } from "@hono/node-server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Hono } from "hono";
import { DateTime } from "luxon";
import pg from "pg";
import { parseConfig } from "./config.ts";
import { createPostgresStore } from "./db/queries.ts";
import { dryRunLinq } from "./linq/client.ts";
import { createScheduler } from "./scheduler/loop.ts";

const config = parseConfig(process.env);
const app = new Hono();

app.get("/healthz", (context) => context.json({ status: "ok" }));

const pool = config.DATABASE_URL && config.LINQ_DRY_RUN
  ? new pg.Pool({ connectionString: config.DATABASE_URL })
  : undefined;
pool?.on("error", () => console.error("PostgreSQL connection failed"));
const stop = pool && createScheduler({
  store: createPostgresStore(drizzle(pool)), client: dryRunLinq(),
  now: () => DateTime.utc(), softLimit: config.SEND_SOFT_LIMIT,
}).start();
const server = serve({ fetch: app.fetch, port: config.PORT });
function shutdown() {
  stop?.();
  server.close(() => { void pool?.end(); });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
