import 'server-only'
import { SCHEMA } from './schema'

type Row = Record<string, unknown>
export type QueryFn = (text: string, params?: unknown[]) => Promise<Row[]>
type Runner = { query: QueryFn }

const globalForDb = globalThis as unknown as { __canteendb?: Promise<Runner>; __canteenTick?: number }

function normalise(rows: Row[]): Row[] {
  return rows.map((row) => {
    const out: Row = {}
    for (const [key, value] of Object.entries(row)) {
      out[key] = value instanceof Date ? value.toISOString() : typeof value === 'bigint' ? Number(value) : value
    }
    return out
  })
}

async function createLocal(): Promise<Runner> {
  const { PGlite } = await import('@electric-sql/pglite')
  const { mkdirSync } = await import('node:fs')
  const dir = process.env.PGLITE_DIR ?? '.data/pglite'
  mkdirSync(dir, { recursive: true })
  const client = new PGlite(dir)
  await client.exec(SCHEMA.join(';\n'))
  return { query: async (text, params = []) => normalise((await client.query<Row>(text, params)).rows) }
}

async function createNeon(url: string): Promise<Runner> {
  const { neon } = await import('@neondatabase/serverless')
  const sql = neon(url)
  await sql.transaction(SCHEMA.map((statement) => sql.query(statement)))
  return { query: async (text, params = []) => normalise((await sql.query(text, params)) as Row[]) }
}

async function init(): Promise<Runner> {
  const url = process.env.DATABASE_URL
  if (!url && process.env.VERCEL) throw new Error('DATABASE_URL is required on Vercel.')
  const runner = url ? await createNeon(url) : await createLocal()
  const { seedIfEmpty } = await import('./seed')
  await seedIfEmpty(runner.query)
  return runner
}

function runner(): Promise<Runner> {
  globalForDb.__canteendb ??= init().catch((error: unknown) => {
    globalForDb.__canteendb = undefined
    throw error
  })
  return globalForDb.__canteendb
}

/** Sales demo: sample traffic keeps flowing so the dashboard, kitchen and token board look alive. */
export const DEMO_MODE = process.env.DEMO_MODE === '1' || process.env.NODE_ENV !== 'production'

async function demoTick(db: Runner) {
  const last = globalForDb.__canteenTick ?? 0
  if (!DEMO_MODE || Date.now() - last < 30_000) return
  globalForDb.__canteenTick = Date.now()
  try {
    const { demoTopUp } = await import('./seed')
    await demoTopUp(db.query)
  } catch (error) {
    console.error('Demo top-up failed', error)
  }
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const db = await runner()
  await demoTick(db)
  return (await db.query(text, params)) as T[]
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(text, params))[0] ?? null
}

/** Direct access without the demo tick (reset, seed). */
export async function raw(): Promise<QueryFn> {
  return (await runner()).query
}
