import "server-only";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Both drivers expose the same query-builder surface; PGlite's type is used for both.
export type Db = PgliteDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

const globalForDb = globalThis as unknown as { __db?: Promise<Db>; __dbMigrations?: number; __dbMigrating?: Promise<void> };

/**
 * The postgres.js clients for production. Drizzle turns off postgres.js's own
 * JSON serialisation on the client it is given (it sends JSON as text itself);
 * the transaction pool must get the same settings, or everything written inside
 * a transaction is JSON-encoded twice and stored as a string.
 */
export function productionClients(url: string, opts: { max?: number } = {}) {
  const options = { prepare: false, max_pipeline: 0, max: opts.max ?? 10, idle_timeout: 20, max_lifetime: 60 * 10, connect_timeout: 10 };
  const client = postgres(url, options as Parameters<typeof postgres>[1]);
  // With max_pipeline 0, postgres.js never reserves the connection that runs
  // BEGIN, so every transaction fails with UNSAFE_TRANSACTION. Transactions
  // get their own small pool that can reserve; their queries are sequential.
  const txClient = postgres(url, { ...options, max: Math.min(5, options.max), max_pipeline: 1 } as Parameters<typeof postgres>[1]);
  // Share the type parsers and serialisers, so Drizzle's changes to `client`
  // (made when it wraps the client) apply to transactions too.
  txClient.options.parsers = client.options.parsers;
  txClient.options.serializers = client.options.serializers;
  client.begin = txClient.begin.bind(txClient) as typeof client.begin;
  return { client, txClient };
}

function postgresDb(url: string, max?: number): Db {
  // Production Postgres (e.g. Supabase). Migrations run via `npm run db:migrate`.
  // Supabase's transaction pooler (Supavisor) can stall when several queries are
  // pipelined on one connection, which happens once pooled connections are warm.
  // So: one query in flight per connection, no prepared statements, and short
  // idle and connect timeouts so a dead serverless socket is never reused.
  // `max_pipeline` is a real postgres.js option that its type definitions omit.
  const { client } = productionClients(url, { max });
  return drizzlePostgres({ client, schema }) as unknown as Db;
}

// --- Cloudflare Workers -------------------------------------------------------------
// A Worker may not use a socket opened while handling another request, so a module-wide
// pool would fail on the second request. There, each request gets its own small client,
// keyed on that request's ExecutionContext. Hyperdrive (binding HYPERDRIVE) pools the real
// connections to Postgres, so opening one per request is cheap.

const isWorkers = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
const perRequest = new WeakMap<object, Db>();

async function workersDb(): Promise<Db> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env, ctx } = await getCloudflareContext({ async: true });
  const hyperdrive = (env as unknown as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE;
  const url = hyperdrive?.connectionString ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL (or a HYPERDRIVE binding) is required on Cloudflare.");
  let db = perRequest.get(ctx);
  if (!db) {
    db = postgresDb(url, 5);
    perRequest.set(ctx, db);
  }
  return db;
}

// --- Node.js (Vercel, `next start`, dev, tests) -------------------------------------------

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return postgresDb(url);
  // Production builds leave the embedded database out (it is several MB of WASM, too big for a
  // Cloudflare Worker), so they need DATABASE_URL. `NODE_ENV` is inlined at build time, which
  // lets the bundler drop the import below.
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is not set.");
  // Local development and tests: embedded Postgres, migrated on first use.
  const { connectPglite, migrationCount } = await import("@/db/pglite");
  const db = await connectPglite();
  globalForDb.__dbMigrations = migrationCount();
  return db;
}

export async function getDb(): Promise<Db> {
  if (isWorkers) return workersDb();
  globalForDb.__db ??= connect().catch((err) => {
    // Don't cache a failed connection; the next request retries.
    globalForDb.__db = undefined;
    throw err;
  });
  const db = await globalForDb.__db;
  // Embedded dev database: apply migrations added while the server was running.
  if (process.env.NODE_ENV !== "production" && !process.env.DATABASE_URL) {
    const { migrate, migrationCount } = await import("@/db/pglite");
    if (migrationCount() !== globalForDb.__dbMigrations) {
      globalForDb.__dbMigrating ??= migrate(db)
        .then(() => void (globalForDb.__dbMigrations = migrationCount()))
        .finally(() => (globalForDb.__dbMigrating = undefined));
      await globalForDb.__dbMigrating;
    }
  }
  return db;
}

export { schema };
