/* One small query interface over two databases: Supabase Postgres when
   DATABASE_URL is set, otherwise an embedded Postgres for local testing.
   Both run the same SQL.

     query(sql, params)        -> rows
     tx(async q => { ... })    -> runs in a transaction; use q, not query, inside */

import fs from "node:fs/promises";
import path from "node:path";
import { config, live, BACKEND_DIR } from "./config.js";

let driver = null;

async function connectPostgres() {
  const { default: pg } = await import("pg");
  const host = new URL(config.databaseUrl).hostname;
  const local = ["localhost", "127.0.0.1"].includes(host);
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: 7, // Supabase's session pooler allows 15 in all: room for two copies of the backend
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 120000, // opening a connection takes about a second, so keep them between visits
    keepAlive: true,
    // Encrypted. Supabase signs with its own certificate authority, so it isn't in Node's trusted list.
    ssl: local ? false : { rejectUnauthorized: false },
  });
  pool.on("error", e => console.error("Idle database connection lost:", e.message));
  // a connection lost while in use fails its query; without a listener it would also stop the backend
  pool.on("connect", client => client.on("error", () => {}));
  /* A short network drop gets a second try. Nothing has been sent yet, so nothing can run twice.
     An answer from the database itself, like a wrong password, has a severity and isn't retried. */
  const open = () => pool.connect().catch(e => {
    if (e.severity) throw e;
    console.warn("Database connection failed, trying again:", e.message);
    return pool.connect();
  });
  return {
    query: async (sql, params) => {
      const client = await open();
      let broken;
      try { return (await client.query(sql, params)).rows; }
      catch (e) { broken = e; throw e; }
      finally { client.release(broken); }
    },
    exec: sql => pool.query(sql),
    tx: async fn => {
      const client = await open();
      let broken;
      try {
        await client.query("begin");
        const out = await fn(async (sql, params) => (await client.query(sql, params)).rows);
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback").catch(err => { broken = err; });
        throw e;
      } finally { client.release(broken); }
    },
    close: () => pool.end(),
  };
}

async function connectLocal() {
  const { PGlite } = await import("@electric-sql/pglite");
  let dir;
  if (!config.test) {
    dir = path.join(config.dataDir, "pg");
    await fs.mkdir(config.dataDir, { recursive: true });
  }
  const db = await PGlite.create(dir);
  return {
    query: async (sql, params) => (await db.query(sql, params)).rows,
    exec: sql => db.exec(sql),
    tx: fn => db.transaction(t => fn(async (sql, params) => (await t.query(sql, params)).rows)),
    close: () => db.close(),
  };
}

export async function connect() {
  if (!driver) driver = live.db ? await connectPostgres() : await connectLocal();
}
export const query = (sql, params) => driver.query(sql, params);
export const tx = fn => driver.tx(fn);
export async function disconnect() { if (driver) { await driver.close(); driver = null; } }

/* Apply any files in db/migrations that haven't run yet */
export async function migrate() {
  await driver.exec("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now()); alter table schema_migrations enable row level security;");
  const done = new Set((await query("select name from schema_migrations")).map(r => r.name));
  const dir = path.join(BACKEND_DIR, "db/migrations");
  const ran = [];
  for (const name of (await fs.readdir(dir)).filter(f => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    const sql = await fs.readFile(path.join(dir, name), "utf8");
    // sent as one batch, so either all of it applies or none does
    await driver.exec(`${sql}\ninsert into schema_migrations (name) values ('${name}');`);
    ran.push(name);
  }
  return ran;
}
