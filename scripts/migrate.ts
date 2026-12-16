import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { databaseUrlSchema } from "../src/config.ts";
import { DATABASE_LOCK_NAMESPACE, MIGRATION_LOCK } from "../src/db/locks.ts";

const databaseUrl = databaseUrlSchema.safeParse(process.env.DATABASE_URL);
if (!databaseUrl.success) throw new Error("Set DATABASE_URL to a PostgreSQL connection URL");

async function grantMigrationPermissions(connection: pg.PoolClient, appConnectionString: string, adminConnectionString: string) {
  const bootstrapUrl = databaseUrlSchema.safeParse(adminConnectionString);
  if (!bootstrapUrl.success) throw new Error("Set DATABASE_BOOTSTRAP_URL to a PostgreSQL connection URL");

  const appUrl = new URL(appConnectionString);
  const adminUrl = new URL(bootstrapUrl.data);
  if (appUrl.hostname !== adminUrl.hostname || (appUrl.port || "5432") !== (adminUrl.port || "5432")) {
    throw new Error("DATABASE_BOOTSTRAP_URL must target the same PostgreSQL server as DATABASE_URL");
  }

  const { rows: [access] } = await connection.query<{
    database: string;
    role: string;
    canCreateSchema: boolean;
    canUsePublic: boolean;
  }>(`
    select current_database() as database, current_user as role,
      has_database_privilege(current_database(), 'CREATE') as "canCreateSchema",
      (has_schema_privilege('public', 'USAGE') and has_schema_privilege('public', 'CREATE')) as "canUsePublic"
  `);
  if (!access) throw new Error("Could not determine Cue's database permissions");
  if (access.canCreateSchema && access.canUsePublic) return;

  adminUrl.pathname = appUrl.pathname;
  const admin = new pg.Client({ connectionString: adminUrl.href, connectionTimeoutMillis: 5000 });
  try {
    await admin.connect();
    const { rows: [target] } = await admin.query<{ database: string }>("select current_database() as database");
    if (target?.database !== access.database) throw new Error("The administrator connection must use Cue's database");

    const database = pg.escapeIdentifier(access.database);
    const role = pg.escapeIdentifier(access.role);
    await admin.query("BEGIN");
    if (!access.canCreateSchema) await admin.query(`GRANT CREATE ON DATABASE ${database} TO ${role}`);
    if (!access.canUsePublic) await admin.query(`GRANT USAGE, CREATE ON SCHEMA public TO ${role}`);
    await admin.query("COMMIT");
  } finally {
    await admin.end();
  }
}

const pool = new pg.Pool({ connectionString: databaseUrl.data, connectionTimeoutMillis: 5000 });
try {
  const connection = await pool.connect();
  try {
    await connection.query("select pg_advisory_lock($1, $2)", [DATABASE_LOCK_NAMESPACE, MIGRATION_LOCK]);
    if (process.env.DATABASE_BOOTSTRAP_URL) {
      await grantMigrationPermissions(connection, databaseUrl.data, process.env.DATABASE_BOOTSTRAP_URL);
    }
    await migrate(drizzle(connection), { migrationsFolder: "drizzle" });
  } finally {
    connection.release(true);
  }
} finally {
  await pool.end();
}
