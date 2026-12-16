import { setTimeout as wait } from "node:timers/promises";
import type pg from "pg";

export const DATABASE_LOCK_NAMESPACE = 0x437565;
export const MIGRATION_LOCK = 1;
const WORKER_LOCK = 2;

export function runDatabaseWorker(pool: pg.Pool, start: () => () => Promise<void>) {
  const shutdown = new AbortController();

  async function run(): Promise<void> {
    while (!shutdown.signal.aborted) {
      let connection: pg.PoolClient | undefined;
      try {
        connection = await pool.connect();
        const lost = new AbortController();
        connection.on("error", () => lost.abort());
        connection.once("end", () => lost.abort());
        const signal = AbortSignal.any([shutdown.signal, lost.signal]);
        const result = await connection.query<{ acquired: boolean }>("select pg_try_advisory_lock($1, $2) as acquired", [
          DATABASE_LOCK_NAMESPACE, WORKER_LOCK,
        ]);
        if (result.rows[0]?.acquired && !signal.aborted) {
          const stop = start();
          await new Promise<void>((resolve) => {
            if (signal.aborted) resolve();
            else signal.addEventListener("abort", () => resolve(), { once: true });
          });
          await stop();
        }
      } catch {
        if (!shutdown.signal.aborted) console.warn("Cue could not claim the scheduler lock");
      } finally {
        // Closing the session releases its lock. Wait for active work before closing it on shutdown.
        connection?.release(true);
      }
      if (!shutdown.signal.aborted) {
        await wait(3000, undefined, { signal: shutdown.signal }).catch(() => undefined);
      }
    }
  }

  const running = run();
  return () => {
    shutdown.abort();
    return running;
  };
}
