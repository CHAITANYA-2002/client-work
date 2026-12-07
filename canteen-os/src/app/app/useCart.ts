'use client'

import { useEffect, useState } from 'react'

const KEY = 'rasoi-cart-v1'
const MAX_AGE_MS = 6 * 60 * 60 * 1000

/** Cart that survives a refresh or a closed tab (for a few hours), kept in this phone's storage. */
export function useCart() {
  const [cart, setCart] = useState<Map<number, number>>(new Map())
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at: number; lines: [number, number][] } | null
      if (saved && Date.now() - saved.at < MAX_AGE_MS && Array.isArray(saved.lines)) {
        const valid = saved.lines.filter(([id, qty]) => Number.isInteger(id) && Number.isInteger(qty) && qty > 0 && qty <= 50)
        setCart(new Map(valid))
      }
    } catch {
      localStorage.removeItem(KEY)
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (!loaded) return
    if (cart.size) localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), lines: [...cart] }))
    else localStorage.removeItem(KEY)
  }, [cart, loaded])

  function add(id: number, delta: number) {
    setCart((c) => {
      const next = new Map(c)
      const qty = Math.min((next.get(id) ?? 0) + delta, 50)
      if (qty <= 0) next.delete(id)
      else next.set(id, qty)
      return next
    })
  }

  function remove(id: number) {
    setCart((c) => {
      const next = new Map(c)
      next.delete(id)
      return next
    })
  }

  return { cart, add, remove, clear: () => setCart(new Map()) }
}
