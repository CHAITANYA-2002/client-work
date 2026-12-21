import { managerScope } from '@/lib/auth'
import { listCategories, listDishes } from '@/lib/store'
import { PickOutlet } from '../PickOutlet'
import { MenuManager } from './MenuManager'

export const metadata = { title: 'Menu' }

export default async function MenuPage() {
  const outlet = await managerScope()
  if (!outlet) return <PickOutlet what="menu" />
  const [categories, dishes] = await Promise.all([listCategories(outlet), listDishes(outlet)])
  return (
    <div className="mx-auto max-w-7xl">
      <MenuManager categories={categories} dishes={dishes} />
    </div>
  )
}
