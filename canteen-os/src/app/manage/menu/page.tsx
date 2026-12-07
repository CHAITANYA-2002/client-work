import { listCategories, listDishes } from '@/lib/store'
import { MenuManager } from './MenuManager'

export const metadata = { title: 'Menu' }

export default async function MenuPage() {
  const [categories, dishes] = await Promise.all([listCategories(), listDishes()])
  return (
    <div className="mx-auto max-w-7xl">
      <MenuManager categories={categories} dishes={dishes} />
    </div>
  )
}
