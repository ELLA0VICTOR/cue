import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { databaseUrlSchema } from "../src/config.ts";

const databaseUrl = databaseUrlSchema.safeParse(process.env.DATABASE_URL);
if (!databaseUrl.success) throw new Error("Set DATABASE_URL to a PostgreSQL connection URL");

const pool = new pg.Pool({ connectionString: databaseUrl.data });
try {
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
} finally {
  await pool.end();
}
