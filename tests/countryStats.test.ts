import { drizzle } from "drizzle-orm/node-postgres";
import { DateTime } from "luxon";
import pg from "pg";
import { expect, it } from "vitest";
import { createPostgresStore } from "../src/db/queries.ts";
import { landingRoutes } from "../src/http/landing.ts";

const databaseUrl = process.env.CUE_TEST_DATABASE_URL;

it.skipIf(!databaseUrl)("counts confirmed planning cities for email handles without double counting calling codes", async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1, idleTimeoutMillis: 0 });
  try {
    // These tables are private to this connection and disappear when it closes.
    await pool.query(`
      create temp table users (
        id integer primary key, handle_hash text, chat_id text, is_tester boolean,
        country_code text, city text, tz text, zone_known boolean
      );
      create temp table plans (owner_user_id integer, mode text, details jsonb);
      create temp table outbox (user_id integer, step_ids uuid[], status text, chat_id text);
      create temp table metrics_daily (sends integer);
      insert into users values
        (1, 'email-lagos', 'live-1', false, null, 'Lagos', 'Africa/Lagos', true),
        (2, 'phone-nigeria', 'live-2', false, '234', null, 'Africa/Lagos', true),
        (3, 'phone-uk', 'live-3', false, '44', 'Lagos', 'Africa/Lagos', true),
        (4, 'unknown', 'live-4', false, null, null, 'America/New_York', false),
        (5, 'default-only', 'live-5', false, null, null, 'Africa/Lagos', true),
        (6, 'different-zone', 'live-6', false, null, 'Accra', 'Africa/Lagos', true),
        (7, 'unconfirmed', 'live-7', false, null, 'Nairobi', 'Africa/Nairobi', false),
        (8, 'tester', 'live-8', true, null, 'Dublin', 'Europe/Dublin', true),
        (9, 'dry-run', 'dry-run:9', false, null, 'Sydney', 'Australia/Sydney', true),
        (10, 'excluded', 'live-10', false, null, 'Johannesburg', 'Africa/Johannesburg', true);
    `);
    const store = createPostgresStore(drizzle(pool));
    const now = DateTime.fromISO("2026-12-25T09:00:00Z");
    const app = landingRoutes({ changelog: "", stats: () => store.stats(["excluded"], now), official: () => null });
    const fetchStats = async () => {
      const response = await app.request("/stats.json");
      expect(response.status).toBe(200);
      return response.json();
    };

    await pool.query("insert into plans values (1, 'real', '{}'), (1, 'real', '{}')");
    expect(await fetchStats()).toMatchObject({ countries: 1, realCooks: 1, plansCreated: 2 });

    await pool.query("insert into plans select id, 'real', '{}'::jsonb from users where id > 1");
    expect(await fetchStats()).toMatchObject({ countries: 2, realCooks: 7, plansCreated: 8 });
  } finally {
    await pool.end();
  }
});
