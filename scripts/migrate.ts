import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { databaseUrlSchema } from "../src/config.ts";
import { DATABASE_LOCK_NAMESPACE, MIGRATION_LOCK } from "../src/db/locks.ts";

const databaseUrl = databaseUrlSchema.safeParse(process.env.DATABASE_URL);
if (!databaseUrl.success) throw new Error("Set DATABASE_URL to a PostgreSQL connection URL");

const pool = new pg.Pool({ connectionString: databaseUrl.data, connectionTimeoutMillis: 5000 });
try {
  const connection = await pool.connect();
  try {
    await connection.query("select pg_advisory_lock($1, $2)", [DATABASE_LOCK_NAMESPACE, MIGRATION_LOCK]);
    await migrate(drizzle(connection), { migrationsFolder: "drizzle" });
  } finally {
    connection.release(true);
  }
} finally {
  await pool.end();
}
