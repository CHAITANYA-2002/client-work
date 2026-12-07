export type MenuCategory = { id: number; name: string; icon: string }

export type MenuDish = {
  id: number
  category_id: number
  name: string
  description: string
  emoji: string
  price: number
  veg: boolean
  station: string
  prep_min: number
  calories: number
  shifts: string[]
  tags: string[]
  available: boolean
  stock: number | null
  rating?: number | null
  ratings?: number
  bestseller?: boolean
  image?: string | null
}

export type Menu = { categories: MenuCategory[]; dishes: MenuDish[] }

export type CartLine = { dish: MenuDish; qty: number }
