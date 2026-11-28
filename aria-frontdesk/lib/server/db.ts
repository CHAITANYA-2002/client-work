import "server-only";
import { SCHEMA } from "./schema";

export type Row = Record<string, unknown>;
type Query = (text: string, params?: unknown[]) => Promise<Row[]>;
export type Statement = [text: string, params?: unknown[]];

interface Db {
  query: Query;
  /** all or nothing */
  batch: (list: Statement[]) => Promise<void>;
}

const g = globalThis as unknown as { __ariaDb?: Promise<Db> };

/** BIGINT arrives as string from Postgres drivers; every bigint we store fits a JS number. */
function tidy(rows: Row[]): Row[] {
  return rows.map((r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "bigint" ? Number(v) : v]))
  );
}

const BIGINT_COLS = new Set([
  "clock_offset", "busy_until", "created_at", "updated_at", "last_active", "last_tick", "last_at", "last_outreach", "offered_at", "reminded_at", "called_at_ms", "checkin_at", "room_at", "ring_until", "started_at", "ended_at", "n", "total", "id_num",
]);

function numeric(rows: Row[]): Row[] {
  return tidy(rows).map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, typeof v === "string" && BIGINT_COLS.has(k) && /^-?\d+$/.test(v) ? Number(v) : v])
    )
  );
}

async function local(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.ARIA_DATA_DIR ?? ".data/pg";
  if (dir !== "memory://") {
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir, { recursive: true });
  }
  const pg = new PGlite(dir);
  await pg.exec(SCHEMA.join(";\n"));
  return {
    query: async (text, params = []) => numeric((await pg.query<Row>(text, params)).rows),
    batch: async (list) => {
      await pg.transaction(async (tx) => {
        for (const [text, params] of list) await tx.query(text, params ?? []);
      });
    },
  };
}

async function remote(url: string): Promise<Db> {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  // cold starts check one row; only the first ever run creates the tables, under a lock
  const ready = await sql.query("SELECT to_regclass('schema_v3') IS NOT NULL AS ok");
  if (!(ready[0] as { ok: boolean }).ok) {
    await sql.transaction([
      sql.query("SELECT pg_advisory_xact_lock(720431)"),
      ...SCHEMA.map((stmt) => sql.query(stmt)),
      sql.query("CREATE TABLE IF NOT EXISTS schema_v3 (id INT)"),
    ]);
  }
  return {
    query: async (text, params = []) => numeric((await sql.query(text, params)) as Row[]),
    batch: async (list) => {
      await sql.transaction(list.map(([text, params]) => sql.query(text, params ?? [])));
    },
  };
}

function db(): Promise<Db> {
  g.__ariaDb ??= (process.env.DATABASE_URL ? remote(process.env.DATABASE_URL) : local()).catch((e: unknown) => {
    g.__ariaDb = undefined;
    throw e;
  });
  return g.__ariaDb;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await (await db()).query(text, params)) as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(text, params))[0] ?? null;
}

export async function batch(list: Statement[]): Promise<void> {
  await (await db()).batch(list);
}

/** Bulk insert through one JSON parameter: one round trip however many rows. */
export function bulk(table: string, types: Record<string, string>, rows: Row[]): Statement[] {
  if (rows.length === 0) return [];
  const cols = Object.keys(types);
  const defs = cols.map((c) => `${c} ${types[c]}`).join(", ");
  return [[`INSERT INTO ${table} (${cols.join(", ")}) SELECT ${cols.join(", ")} FROM jsonb_to_recordset($1::jsonb) AS t(${defs})`, [JSON.stringify(rows)]]];
}

export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";
}
