import { handle, ok } from '@/lib/api'
import { photoFor } from '@/lib/dish-photos'
import { resolveOutlet } from '@/lib/outlets'
import { dishStats, listCategories, listDishes } from '@/lib/store'

export const dynamic = 'force-dynamic'

const BESTSELLERS = 12

/** Public menu of one outlet: /api/menu?outlet=2 (the first open outlet when none is given). */
export const GET = handle(async (req: Request) => {
  const outlet = await resolveOutlet(Number(new URL(req.url).searchParams.get('outlet')) || null)
  const [categories, dishes, stats] = await Promise.all([listCategories(outlet.id), listDishes(outlet.id), dishStats()])
  const byId = new Map(stats.map((s) => [s.id, s]))
  const top = new Set([...stats].sort((a, b) => b.sold - a.sold).slice(0, BESTSELLERS).map((s) => s.id))
  return ok({
    outlet: { id: outlet.id, name: outlet.name, site: outlet.site },
    categories,
    dishes: dishes.map(({ active: _active, ...d }) => {
      const s = byId.get(d.id)
      return { ...d, image: photoFor(d.name), rating: s && s.ratings >= 5 ? s.rating : null, ratings: s?.ratings ?? 0, bestseller: top.has(d.id) }
    }),
  })
})
