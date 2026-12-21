'use server'

import { revalidatePath } from 'next/cache'
import { ZodError } from 'zod'
import { ownerPinHash, requireStaff } from '@/lib/auth'
import { OrderError } from '@/lib/orders'
import { outletInput, saveOutlet } from '@/lib/outlets'

export async function saveOutletAction(input: unknown): Promise<{ error?: string; ok?: string; id?: number }> {
  await requireStaff('manager')
  try {
    const { id, pinsChanged } = await saveOutlet(outletInput.parse(input), await ownerPinHash())
    revalidatePath('/manage', 'layout')
    return { ok: pinsChanged ? 'Saved. Staff at this outlet sign in with the new PIN from now.' : 'Saved.', id }
  } catch (error) {
    if (error instanceof OrderError) return { error: error.message }
    if (error instanceof ZodError) return { error: error.issues[0]?.message ?? 'Check the details.' }
    console.error('Saving outlet failed', error)
    return { error: 'Could not save. Please try again.' }
  }
}
