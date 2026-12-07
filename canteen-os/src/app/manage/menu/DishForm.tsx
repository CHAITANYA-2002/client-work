'use client'

import { useActionState, useEffect } from 'react'
import { X } from 'lucide-react'
import type { MenuCategory, MenuDish } from '@/components/types'
import { DISH_TAGS, SHIFTS, STATIONS } from '@/lib/shifts'
import { saveDishAction } from '../actions'

export function DishForm({ dish, categories, onClose }: { dish: MenuDish | null; categories: MenuCategory[]; onClose: () => void }) {
  const [state, action, pending] = useActionState(saveDishAction, {})
  useEffect(() => {
    if (state.ok) {
      const t = setTimeout(onClose, 700)
      return () => clearTimeout(t)
    }
  }, [state.ok, onClose])

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/50 p-4" onClick={onClose}>
      <form action={action} onClick={(e) => e.stopPropagation()} className="pop-in max-h-[92vh] w-full max-w-xl overflow-auto rounded-2xl bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{dish ? 'Edit dish' : 'Add dish'}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-mute hover:bg-paper" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {dish && <input type="hidden" name="id" value={dish.id} />}
        <div className="mt-4 grid grid-cols-[80px_1fr] gap-3">
          <label>
            <span className="text-xs font-semibold text-mute">Icon</span>
            <input name="emoji" defaultValue={dish?.emoji ?? '🍽️'} className="field mt-1 text-center text-2xl" maxLength={8} required />
          </label>
          <label>
            <span className="text-xs font-semibold text-mute">Dish name</span>
            <input name="name" defaultValue={dish?.name} className="field mt-1" required minLength={2} maxLength={60} />
          </label>
        </div>
        <label className="mt-3 block">
          <span className="text-xs font-semibold text-mute">Short description</span>
          <input name="description" defaultValue={dish?.description} className="field mt-1" maxLength={120} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label>
            <span className="text-xs font-semibold text-mute">Price ₹ (incl. GST)</span>
            <input name="price" type="number" step="0.5" min="1" defaultValue={dish ? dish.price / 100 : ''} className="field mt-1 num" required />
          </label>
          <label>
            <span className="text-xs font-semibold text-mute">Category</span>
            <select name="category_id" defaultValue={dish?.category_id ?? categories[0]?.id} className="field mt-1">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-mute">Kitchen station</span>
            <select name="station" defaultValue={dish?.station ?? 'hot'} className="field mt-1">
              {STATIONS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-mute">Prep time (min)</span>
            <input name="prep_min" type="number" min="0" max="60" defaultValue={dish?.prep_min ?? 5} className="field mt-1 num" />
          </label>
          <label>
            <span className="text-xs font-semibold text-mute">Calories</span>
            <input name="calories" type="number" min="0" defaultValue={dish?.calories ?? 0} className="field mt-1 num" />
          </label>
          <label>
            <span className="text-xs font-semibold text-mute">Batch count</span>
            <input name="stock" type="number" min="0" defaultValue={dish?.stock ?? ''} placeholder="Unlimited" className="field mt-1 num" />
          </label>
        </div>
        <fieldset className="mt-4">
          <legend className="text-xs font-semibold text-mute">Served during</legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {SHIFTS.map((s) => (
              <label key={s.key} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-sm has-[:checked]:border-leaf has-[:checked]:bg-leaf-soft">
                <input type="checkbox" name="shifts" value={s.key} defaultChecked={dish ? dish.shifts.includes(s.key) : true} className="accent-[#1f5641]" />
                {s.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-4">
          <legend className="text-xs font-semibold text-mute">Badges on the menu</legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {DISH_TAGS.map((t) => (
              <label key={t.key} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-sm has-[:checked]:border-leaf has-[:checked]:bg-leaf-soft">
                <input type="checkbox" name="tags" value={t.key} defaultChecked={dish?.tags.includes(t.key) ?? false} className="accent-[#1f5641]" />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-4 flex gap-5 text-sm font-semibold">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="veg" defaultChecked={dish?.veg ?? true} className="accent-[#1f5641]" /> Vegetarian
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="available" defaultChecked={dish?.available ?? true} className="accent-[#1f5641]" /> Available now
          </label>
        </div>
        {state.error && <p className="mt-4 rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{state.error}</p>}
        {state.ok && <p className="mt-4 rounded-lg bg-leaf-soft px-3 py-2 text-sm text-leaf">{state.ok}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Cancel
          </button>
          <button className="btn btn-primary" disabled={pending}>
            {pending ? 'Saving…' : 'Save dish'}
          </button>
        </div>
      </form>
    </div>
  )
}
