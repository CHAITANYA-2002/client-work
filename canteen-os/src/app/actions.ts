'use server'

import { redirect } from 'next/navigation'
import { ROLES, employeeLogin, employeeLogout, staffLogin, staffLogout, unlockKiosk, type Role } from '@/lib/auth'

const HOME: Record<Role, string> = { manager: '/manage', cashier: '/pos', kitchen: '/kitchen' }

function safeNext(next: string) {
  return next.startsWith('/') && !next.startsWith('//') ? next : ''
}

export async function staffLoginAction(_: unknown, form: FormData): Promise<{ error?: string }> {
  const role = String(form.get('role')) as Role
  const pin = String(form.get('pin') ?? '').trim()
  if (!ROLES.includes(role) || !/^\d{4,6}$/.test(pin)) return { error: 'Enter your 4-digit PIN.' }
  const outlet = Number(form.get('outlet')) || 1
  const result = await staffLogin(role, pin, outlet)
  if (result.locked) return { error: 'Too many wrong PINs. Try again in 15 minutes.' }
  if (!result.ok || !result.role) return { error: 'Wrong PIN. Check with the canteen manager.' }
  // The PIN decides the screen: a counter PIN typed with "Manager" selected still opens the counter.
  const next = safeNext(String(form.get('next') ?? ''))
  redirect(result.role === role || result.role === 'manager' ? next || HOME[result.role] : HOME[result.role])
}

export async function staffLogoutAction() {
  await staffLogout()
  redirect('/login')
}

export async function employeeLoginAction(_: unknown, form: FormData): Promise<{ error?: string }> {
  const code = String(form.get('code') ?? '').trim()
  const pin = String(form.get('pin') ?? '').trim()
  if (!/^[A-Za-z0-9-]{3,20}$/.test(code) || !/^\d{4,6}$/.test(pin)) return { error: 'Enter your employee ID and PIN.' }
  const result = await employeeLogin(code, pin)
  if (result.locked) return { error: 'Too many wrong attempts. Try again in 15 minutes.' }
  if (!result.ok) return { error: 'Employee ID or PIN is wrong.' }
  redirect('/app')
}

export async function employeeLogoutAction() {
  await employeeLogout()
  redirect('/app/login')
}

export async function unlockKioskAction(_: unknown, form: FormData): Promise<{ error?: string }> {
  const pin = String(form.get('pin') ?? '').trim()
  if (!/^\d{4,6}$/.test(pin)) return { error: 'Enter the counter PIN.' }
  const result = await unlockKiosk(pin, Number(form.get('outlet')) || 1)
  if (result.locked) return { error: 'Too many wrong PINs. Try again in 15 minutes.' }
  if (!result.ok) return { error: 'Wrong PIN.' }
  redirect('/kiosk')
}
