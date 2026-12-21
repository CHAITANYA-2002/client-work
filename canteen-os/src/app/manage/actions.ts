'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { chooseScope, requireStaff, setOwnerPin } from '@/lib/auth'
import { rechargeWallet, saveCustomer, setCustomerActive } from '@/lib/customers'
import { raw } from '@/lib/db'
import { cancelOrder } from '@/lib/orders'
import { resetDemo } from '@/lib/seed'
import { addCategory, archiveDish, getCanteen, saveCanteen, saveDish, setAvailability } from '@/lib/store'
import { oneOutlet } from './scope'

type Result = { error?: string; ok?: string }

const SHIFT_KEYS = ['breakfast', 'lunch', 'snacks', 'dinner', 'night'] as const

const dishForm = z.object({
  id: z.coerce.number().int().positive().optional(),
  category_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(120).default(''),
  emoji: z.string().trim().min(1).max(8),
  price: z.coerce.number().min(1).max(5000),
  veg: z.boolean(),
  station: z.enum(['hot', 'tandoor', 'south', 'chinese', 'snacks', 'drinks']),
  prep_min: z.coerce.number().int().min(0).max(60),
  calories: z.coerce.number().int().min(0).max(3000),
  shifts: z.array(z.enum(SHIFT_KEYS)).min(1, 'Pick at least one shift'),
  tags: z.array(z.enum(['chef', 'spicy', 'healthy', 'new'])).max(4),
  available: z.boolean(),
  stock: z.union([z.literal('').transform(() => null), z.coerce.number().int().min(0).max(9999)]),
})

export async function saveDishAction(_: Result, form: FormData): Promise<Result> {
  await requireStaff('manager')
  const parsed = dishForm.safeParse({
    id: form.get('id') || undefined,
    category_id: form.get('category_id'),
    name: form.get('name'),
    description: form.get('description') ?? '',
    emoji: form.get('emoji'),
    price: form.get('price'),
    veg: form.get('veg') === 'on',
    station: form.get('station'),
    prep_min: form.get('prep_min'),
    calories: form.get('calories') || 0,
    shifts: form.getAll('shifts'),
    tags: form.getAll('tags'),
    available: form.get('available') === 'on',
    stock: form.get('stock') ?? '',
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  const { price, ...rest } = parsed.data
  const outlet = await managerOutlet()
  if (!outlet) return { error: 'Pick an outlet at the top left first.' }
  await saveDish({ ...rest, price: Math.round(price * 100) }, outlet)
  revalidatePath('/manage/menu')
  return { ok: 'Saved. It is live on the counter and the app.' }
}

export async function toggleDishAction(id: number, available: boolean) {
  await requireStaff('manager')
  await setAvailability(id, available, await oneOutlet())
  revalidatePath('/manage/menu')
}

export async function archiveDishAction(id: number) {
  await requireStaff('manager')
  await archiveDish(id, await oneOutlet())
  revalidatePath('/manage/menu')
}

export async function addCategoryAction(form: FormData) {
  await requireStaff('manager')
  const name = String(form.get('name') ?? '').trim().slice(0, 30)
  const icon = String(form.get('icon') ?? '🍽️').trim().slice(0, 8) || '🍽️'
  if (name.length >= 2) await addCategory(name, icon, await oneOutlet())
  revalidatePath('/manage/menu')
}

export async function rechargeAction(_: Result, form: FormData): Promise<Result> {
  await requireStaff('manager')
  const id = Number(form.get('id'))
  const amount = Number(form.get('amount'))
  const mode = String(form.get('mode') ?? 'UPI')
  if (!Number.isFinite(amount) || amount < 10 || amount > 20000) return { error: 'Enter an amount between ₹10 and ₹20,000.' }
  const wallet = await rechargeWallet(id, Math.round(amount * 100), `${mode.slice(0, 20)} at counter`)
  revalidatePath(`/manage/customers/${id}`)
  return { ok: `Added ₹${amount}. New balance ₹${(wallet / 100).toLocaleString('en-IN')}.` }
}

const customerForm = z.object({
  id: z.coerce.number().int().positive().optional(),
  emp_code: z.string().trim().regex(/^[A-Za-z0-9-]{2,20}$/, 'Employee ID: letters and numbers only'),
  name: z.string().trim().min(2).max(60),
  dept: z.string().trim().min(2).max(40),
  phone: z.string().trim().regex(/^[0-9+ ]{0,15}$/, 'Phone: digits only'),
  kind: z.enum(['employee', 'guest']),
  pin: z.union([z.literal(''), z.string().regex(/^\d{4}$/, 'PIN must be 4 digits')]),
})

export async function saveCustomerAction(_: Result, form: FormData): Promise<Result> {
  await requireStaff('manager')
  const parsed = customerForm.safeParse(Object.fromEntries(['id', 'emp_code', 'name', 'dept', 'phone', 'kind', 'pin'].map((k) => [k, form.get(k) || (k === 'id' ? undefined : '')])))
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  try {
    const id = await saveCustomer({ ...parsed.data, emp_code: parsed.data.emp_code.toUpperCase(), pin: parsed.data.pin || undefined })
    revalidatePath('/manage/customers')
    if (!parsed.data.id) redirect(`/manage/customers/${id}`)
    return { ok: 'Saved.' }
  } catch (error) {
    if (String(error).includes('duplicate')) return { error: 'That employee ID already exists.' }
    throw error
  }
}

export async function setCustomerActiveAction(id: number, active: boolean) {
  await requireStaff('manager')
  await setCustomerActive(id, active)
  revalidatePath(`/manage/customers/${id}`)
}

export async function cancelOrderAction(id: number) {
  await requireStaff('manager')
  await cancelOrder(id, 'Cancelled by manager', null)
  revalidatePath('/manage/orders')
}

const settingsForm = z.object({
  name: z.string().trim().min(2).max(60),
  site: z.string().trim().max(60),
  gst: z.coerce.number().min(0).max(28),
  upi: z.string().trim().regex(/^[\w.-]{2,}@[\w.-]{2,}$/, 'UPI ID looks wrong (name@bank)'),
  gstin: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z0-9]{13}$/, 'GSTIN should be 15 characters, e.g. 08ABCDE1234F1Z5')]),
  fssai: z.union([z.literal(''), z.string().trim().regex(/^\d{14}$/, 'FSSAI licence number is 14 digits')]),
})

export async function saveSettingsAction(_: Result, form: FormData): Promise<Result> {
  await requireStaff('manager')
  const parsed = settingsForm.safeParse(Object.fromEntries(['name', 'site', 'gst', 'upi', 'gstin', 'fssai'].map((k) => [k, form.get(k) ?? ''])))
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  const current = await getCanteen()
  await saveCanteen({ ...current, ...parsed.data })
  revalidatePath('/', 'layout')
  return { ok: 'Settings saved.' }
}

/** Owner PIN only: counter and kitchen PINs are set per outlet on the Outlets page. */
export async function changePinAction(_: Result, form: FormData): Promise<Result> {
  await requireStaff('manager')
  const pin = String(form.get('pin') ?? '')
  if (!/^\d{4,6}$/.test(pin)) return { error: 'PIN must be 4–6 digits.' }
  try {
    await setOwnerPin(pin)
  } catch {
    return { error: 'An outlet counter or kitchen already uses this PIN. Pick a different one.' }
  }
  redirect('/login')
}

/** Owner switches the outlet the manager screens show. */
export async function chooseScopeAction(value: number | 'all') {
  await chooseScope(value === 'all' ? 'all' : Number(value))
  revalidatePath('/manage', 'layout')
}

async function managerOutlet() {
  try {
    return await oneOutlet()
  } catch {
    return null
  }
}

export async function resetDemoAction() {
  await requireStaff('manager')
  await resetDemo(await raw())
  redirect('/manage')
}
