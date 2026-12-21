import 'server-only'
import bcrypt from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { one, q } from './db'
import { listOutlets, outletRoleForPin, resolveOutlet } from './outlets'

export type Role = 'manager' | 'cashier' | 'kitchen'
export const ROLES: Role[] = ['manager', 'cashier', 'kitchen']

const STAFF = 'co_staff'
const EMP = 'co_emp'
const KIOSK = 'co_kiosk'
/** Which outlet the owner is looking at in the manager screens: an outlet id, or 'all'. */
const SCOPE = 'co_outlet'
/** The outlet this device was last signed in at, so the login and kiosk screens pick it by default. */
export const DEVICE_OUTLET = 'co_device_outlet'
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
async function guarded(key: string, check: () => Promise<boolean>, maxFails = MAX_FAILS): Promise<{ ok: boolean; locked?: boolean }> {
  const row = await one<{ value: Guard }>(`SELECT value FROM settings WHERE key = $1`, [key])
  const guard = row?.value ?? { fails: 0, lockedUntil: 0 }
  if (guard.lockedUntil > Date.now()) return { ok: false, locked: true }
  const ok = await check()
  const fails = ok ? 0 : guard.fails + 1
  const next = { fails: fails >= maxFails ? 0 : fails, lockedUntil: fails >= maxFails ? Date.now() + LOCK_MS : 0 }
  await q(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, JSON.stringify(next)])
  return { ok }
}

/** Wrong staff PINs across all outlets together before every staff login pauses for 15 minutes. */
const ALL_OUTLETS_MAX_FAILS = 30

/**
 * Staff PIN check with two limits: 10 wrong PINs lock one outlet's login, and 30 across all outlets lock
 * every login. The owner PIN works at every outlet, so per-outlet limits alone would let someone try it
 * ten times at each outlet.
 */
async function guardedStaff(outletId: number, check: () => Promise<boolean>) {
  let outletLocked = false
  const all = await guarded(
    'pin_guard_staff_all',
    async () => {
      const local = await guarded(`pin_guard_staff:${outletId}`, check)
      outletLocked = !!local.locked
      return local.ok
    },
    ALL_OUTLETS_MAX_FAILS,
  )
  return { ok: all.ok, locked: all.locked || outletLocked }
}

type Pins = Partial<Record<Role, string>>

async function globalPins(): Promise<Pins> {
  const row = await one<{ value: Pins }>(`SELECT value FROM settings WHERE key = 'pins'`)
  return row?.value ?? {}
}

/**
 * Which screen a PIN opens at this outlet. The owner PIN works everywhere; counter and kitchen PINs
 * belong to one outlet. Older databases kept counter and kitchen PINs globally: those still open outlet 1.
 */
async function roleForPin(pin: string, preferred: Role, outletId: number): Promise<Role | null> {
  const global = await globalPins()
  const isOwner = async () => !!global.manager && (await bcrypt.compare(pin, global.manager))
  if (preferred === 'manager' && (await isOwner())) return 'manager'
  const local = await outletRoleForPin(outletId, pin, preferred === 'kitchen' ? 'kitchen' : 'cashier')
  if (local) return local
  if (outletId === 1) {
    for (const role of ['cashier', 'kitchen'] as const) {
      const hash = global[role]
      if (hash && (await bcrypt.compare(pin, hash))) return role
    }
  }
  if (preferred !== 'manager' && (await isOwner())) return 'manager'
  return null
}

export async function staffLogin(preferred: Role, pin: string, outletId: number): Promise<{ ok: boolean; locked?: boolean; role?: Role }> {
  const outlet = await resolveOutlet(outletId)
  let role: Role | null = null
  const result = await guardedStaff(outlet.id, async () => {
    role = await roleForPin(pin, preferred, outlet.id)
    return role !== null
  })
  if (result.ok && role) {
    await setCookie(STAFF, await sign({ role, outlet: role === 'manager' ? null : outlet.id, v: await sessionVersion() }))
    await rememberDevice(outlet.id)
    // The owner lands on every outlet together; the switcher narrows it down.
    if (role === 'manager') await setScope('all')
  }
  return { ...result, role: role ?? undefined }
}

async function rememberDevice(outletId: number) {
  ;(await cookies()).set(DEVICE_OUTLET, String(outletId), { sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 365 })
}

export async function deviceOutlet(): Promise<number | null> {
  const v = Number((await cookies()).get(DEVICE_OUTLET)?.value)
  return Number.isInteger(v) && v > 0 ? v : null
}

export type StaffSession = { role: Role; outlet: number | null }

export async function staffSession(): Promise<StaffSession | null> {
  const payload = await read(STAFF)
  if (!payload || !ROLES.includes(payload.role as Role)) return null
  if (Number(payload.v) !== (await sessionVersion())) return null
  const outlet = payload.outlet === null || payload.outlet === undefined ? null : Number(payload.outlet)
  return { role: payload.role as Role, outlet }
}

// ---- Outlet scope ----

async function setScope(value: number | 'all') {
  ;(await cookies()).set(SCOPE, String(value), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE })
}

/** Owner only: switch the outlet the manager screens show. */
export async function chooseScope(value: number | 'all') {
  const session = await staffSession()
  if (session?.role !== 'manager') throw new AuthError()
  if (value !== 'all') await resolveOutlet(value)
  await setScope(value)
}

/** What the manager screens show: one outlet's id, or null for all outlets together. */
export async function managerScope(): Promise<number | null> {
  const raw = (await cookies()).get(SCOPE)?.value
  if (raw === 'all') return null
  return (await resolveOutlet(Number(raw) || null)).id
}

/**
 * The one outlet a staff screen works on. Counter and kitchen staff are tied to theirs; the owner gets the
 * outlet chosen in the manager screens (or the first, when "all outlets" is chosen).
 */
export async function staffOutlet(session: StaffSession): Promise<number> {
  if (session.role !== 'manager' && session.outlet) return (await resolveOutlet(session.outlet)).id
  return (await resolveOutlet(await managerScope())).id
}

/** For APIs: the staff member must be signed in with one of these roles; gives back role and outlet. */
export async function requireStaffAt(...screens: Role[]): Promise<{ role: Role; outlet: number }> {
  const session = await staffSession()
  if (!session || !screens.some((s) => canUse(session.role, s))) throw new AuthError()
  return { role: session.role, outlet: await staffOutlet(session) }
}

export { listOutlets }

export async function staffRole(): Promise<Role | null> {
  return (await staffSession())?.role ?? null
}

/** Manager can open every screen; others only their own. */
export function canUse(role: Role | null, screen: Role): boolean {
  return role === 'manager' || role === screen
}

export async function requireStaffPage(screen: Role, back: string): Promise<Role> {
  return (await requireStaffScreen(screen, back)).role
}

/** For the counter and kitchen pages: who is signed in, and which outlet the screen is for. */
export async function requireStaffScreen(screen: Role, back: string): Promise<{ role: Role; outlet: number }> {
  const session = await staffSession()
  if (!session || !canUse(session.role, screen)) redirect(`/login?next=${encodeURIComponent(back)}&role=${screen}`)
  return { role: session.role, outlet: await staffOutlet(session) }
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

/** The owner PIN. It must not match any outlet's counter or kitchen PIN. */
export async function setOwnerPin(pin: string) {
  for (const outlet of await listOutlets(true)) {
    if (await outletRoleForPin(outlet.id, pin)) throw new Error('PIN_TAKEN')
  }
  const pins = { ...(await globalPins()), manager: await bcrypt.hash(pin, 10) }
  await q(`INSERT INTO settings (key, value) VALUES ('pins', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(pins)])
  await bumpSessions()
}

export async function ownerPinHash() {
  return (await globalPins()).manager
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

/** The kiosk opens with its outlet's counter PIN, or the owner PIN. */
async function counterPinMatches(pin: string, outletId: number) {
  const role = await roleForPin(pin, 'cashier', outletId)
  return role === 'cashier' || role === 'manager'
}

export async function unlockKiosk(pin: string, outletId: number) {
  const outlet = await resolveOutlet(outletId)
  const result = await guardedStaff(outlet.id, () => counterPinMatches(pin, outlet.id))
  if (result.ok) {
    await setCookie(KIOSK, await sign({ kiosk: true, outlet: outlet.id, v: await sessionVersion() }))
    await rememberDevice(outlet.id)
  }
  return result
}

/** The outlet this kiosk tablet was unlocked for, or null when it is locked. */
export async function kioskOutlet(): Promise<number | null> {
  const payload = await read(KIOSK)
  if (!payload?.kiosk || Number(payload.v) !== (await sessionVersion())) return null
  return Number(payload.outlet) || 1
}

export async function kioskActive(): Promise<boolean> {
  return (await kioskOutlet()) !== null
}

export async function lockKiosk(pin: string) {
  const outletId = (await kioskOutlet()) ?? 1
  const result = await guardedStaff(outletId, () => counterPinMatches(pin, outletId))
  if (result.ok) (await cookies()).delete(KIOSK)
  return result
}
