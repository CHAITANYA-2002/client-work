'use server'

import { revalidatePath } from 'next/cache'
import { ZodError } from 'zod'
import { requireStaff } from '@/lib/auth'
import { deletePurchase, itemInput, moveStock, purchaseInput, recordPurchase, saveStockItem, setPurchasePaid, useInput } from '@/lib/inventory'
import { OrderError } from '@/lib/orders'
import { oneOutlet } from '../scope'

export type Result = { error?: string; ok?: string; id?: number }

/** Known problems become a message on the form; anything else is logged and kept vague. */
async function run(fn: () => Promise<Result>): Promise<Result> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof OrderError) return { error: error.message }
    if (error instanceof ZodError) return { error: error.issues[0]?.message ?? 'Some details are missing or wrong.' }
    console.error('Inventory action failed', error)
    return { error: 'Could not save. Please try again.' }
  }
}

function refresh() {
  revalidatePath('/manage/inventory', 'layout')
}

export async function saveItemAction(input: unknown): Promise<Result> {
  await requireStaff('manager')
  return run(async () => {
    const id = await saveStockItem(itemInput.parse(input), await oneOutlet())
    refresh()
    return { ok: 'Saved.', id }
  })
}

export async function savePurchaseAction(input: unknown): Promise<Result> {
  await requireStaff('manager')
  return run(async () => {
    const { id } = await recordPurchase(purchaseInput.parse(input), await oneOutlet())
    refresh()
    return { ok: 'Bill saved. Stock updated.', id }
  })
}

export async function moveStockAction(input: unknown): Promise<Result> {
  await requireStaff('manager')
  return run(async () => {
    await moveStock(useInput.parse(input), await oneOutlet())
    refresh()
    return { ok: 'Stock updated.' }
  })
}

export async function setPaidAction(id: number, paid: boolean): Promise<Result> {
  await requireStaff('manager')
  return run(async () => {
    await setPurchasePaid(id, paid, await oneOutlet())
    refresh()
    return { ok: paid ? 'Marked as paid.' : 'Marked as due.' }
  })
}

export async function deletePurchaseAction(id: number): Promise<Result> {
  await requireStaff('manager')
  return run(async () => {
    await deletePurchase(id, await oneOutlet())
    refresh()
    return { ok: 'Bill removed and stock taken back out.' }
  })
}
