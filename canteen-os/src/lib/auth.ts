import 'server-only'
import bcrypt from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { one, q } from './db'

export type Role = 'manager' | 'cashier' | 'kitchen'
export const ROLES: Role[] = ['manager', 'cashier', 'kitchen']

const STAFF = 'co_staff'
const EMP = 'co_emp'
const KIOSK = 'co_kiosk'
const MAX_AGE = 60 * 60 * 24 * 14
const MAX_FAILS = 10
const LOCK_MS = 15 * 60_000

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET
  if (!value && process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not configured')
  return new TextEncoder().encode(value ?? 'local-dev-only-secret-canteen-os')
}

async function sign(payload: Record<string, unknown>) {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret())
}

async function setCookie(name: string, token: string) {
  ;(await cookies()).set(name, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE })
}

async function read(name: string) {
  const token = (await cookies()).get(name)?.value
  if (!token) return null
  try {
    return (await jwtVerify(token, secret())).payload
  } catch {
    return null
  }
}

async function sessionVersion(): Promise<number> {
  const row = await one<{ value: number }>(`SELECT value FROM settings WHERE key = 'session_version'`)
  return Number(row?.value ?? 0)
}

type Guard = { fails: number; lockedUntil: number }

/** Counted in the database, so ten wrong PINs lock staff login for 15 minutes on every server. */
async function guarded(key: string, check: () => Promise<boolean>): Promise<{ ok: boolean; locked?: boolean }> {
  const row = await one<{ value: Guard }>(`SELECT value FROM settings WHERE key = $1`, [key])
  const guard = row?.value ?? { fails: 0, lockedUntil: 0 }
  if (guard.lockedUntil > Date.now()) return { ok: false, locked: true }
  const ok = await check()
  const fails = ok ? 0 : guard.fails + 1
  const next = { fails: fails >= MAX_FAILS ? 0 : fails, lockedUntil: fails >= MAX_FAILS ? Date.now() + LOCK_MS : 0 }
  await q(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, JSON.stringify(next)])
  return { ok }
}

/** Which screen a PIN belongs to. The tapped role is tried first; PINs are unique, so the PIN alone decides. */
async function roleForPin(pin: string, preferred: Role): Promise<Role | null> {
  const row = await one<{ value: Record<Role, string> }>(`SELECT value FROM settings WHERE key = 'pins'`)
  for (const role of [preferred, ...ROLES.filter((r) => r !== preferred)]) {
    const hash = row?.value?.[role]
    if (hash && (await bcrypt.compare(pin, hash))) return role
  }
  return null
}

export async function staffLogin(preferred: Role, pin: string): Promise<{ ok: boolean; locked?: boolean; role?: Role }> {
  let role: Role | null = null
  const result = await guarded('pin_guard_staff', async () => {
    role = await roleForPin(pin, preferred)
    return role !== null
  })
  if (result.ok && role) await setCookie(STAFF, await sign({ role, v: await sessionVersion() }))
  return { ...result, role: role ?? undefined }
}

export async function staffRole(): Promise<Role | null> {
  const payload = await read(STAFF)
  if (!payload || !ROLES.includes(payload.role as Role)) return null
  if (Number(payload.v) !== (await sessionVersion())) return null
  return payload.role as Role
}

/** Manager can open every screen; others only their own. */
export function canUse(role: Role | null, screen: Role): boolean {
  return role === 'manager' || role === screen
}

export async function requireStaffPage(screen: Role, back: string): Promise<Role> {
  const role = await staffRole()
  if (!canUse(role, screen)) redirect(`/login?next=${encodeURIComponent(back)}&role=${screen}`)
  return role as Role
}

export async function requireStaff(...screens: Role[]): Promise<Role> {
  const role = await staffRole()
  if (!role || !screens.some((s) => canUse(role, s))) throw new AuthError()
  return role
}

export class AuthError extends Error {
  constructor() {
    super('Please sign in again.')
  }
}

export async function staffLogout() {
  ;(await cookies()).delete(STAFF)
}

export async function bumpSessions() {
  await q(`INSERT INTO settings (key, value) VALUES ('session_version', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(Date.now())])
}

export async function setStaffPin(role: Role, pin: string) {
  const row = await one<{ value: Record<Role, string> }>(`SELECT value FROM settings WHERE key = 'pins'`)
  for (const other of ROLES.filter((r) => r !== role)) {
    const hash = row?.value?.[other]
    if (hash && (await bcrypt.compare(pin, hash))) throw new Error('PIN_TAKEN')
  }
  const pins = { ...(row?.value ?? {}), [role]: await bcrypt.hash(pin, 10) }
  await q(`UPDATE settings SET value = $1 WHERE key = 'pins'`, [JSON.stringify(pins)])
  await bumpSessions()
}

// ---- Employee app ----

/** Checks an employee ID + PIN without signing anyone in (used by the app login and the kiosk wallet). */
export async function verifyEmployee(empCode: string, pin: string): Promise<{ id: number | null; locked?: boolean }> {
  const code = empCode.trim().toUpperCase()
  const row = await one<{ id: number; pin_hash: string | null }>(`SELECT id, pin_hash FROM customers WHERE upper(emp_code) = $1 AND active AND kind = 'employee'`, [code])
  // Counted per employee ID, so one person's typos never lock out the rest of the office.
  const result = await guarded(`pin_guard_emp:${code}`, async () => (row?.pin_hash ? bcrypt.compare(pin, row.pin_hash) : false))
  return { id: result.ok && row ? row.id : null, locked: result.locked }
}

export async function employeeLogin(empCode: string, pin: string) {
  const { id, locked } = await verifyEmployee(empCode, pin)
  if (id) await setCookie(EMP, await sign({ cid: id, v: await sessionVersion() }))
  return { ok: !!id, locked }
}

export async function employeeId(): Promise<number | null> {
  const payload = await read(EMP)
  if (!payload || Number(payload.v) !== (await sessionVersion())) return null
  return Number(payload.cid) || null
}

export async function employeeLogout() {
  ;(await cookies()).delete(EMP)
}

// ---- Self-order kiosk ----
// A staff member unlocks a counter tablet once with the counter (or manager) PIN. The kiosk cookie can only
// place kiosk orders; it opens no staff screen, so a customer on the tablet cannot reach the POS.

async function counterPinMatches(pin: string) {
  const row = await one<{ value: Record<Role, string> }>(`SELECT value FROM settings WHERE key = 'pins'`)
  for (const role of ['cashier', 'manager'] as Role[]) {
    const hash = row?.value?.[role]
    if (hash && (await bcrypt.compare(pin, hash))) return true
  }
  return false
}

export async function unlockKiosk(pin: string) {
  const result = await guarded('pin_guard_staff', () => counterPinMatches(pin))
  if (result.ok) await setCookie(KIOSK, await sign({ kiosk: true, v: await sessionVersion() }))
  return result
}

export async function kioskActive(): Promise<boolean> {
  const payload = await read(KIOSK)
  return !!payload?.kiosk && Number(payload.v) === (await sessionVersion())
}

export async function lockKiosk(pin: string) {
  const result = await guarded('pin_guard_staff', () => counterPinMatches(pin))
  if (result.ok) (await cookies()).delete(KIOSK)
  return result
}
