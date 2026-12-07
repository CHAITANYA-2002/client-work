import type { ShiftKey } from './shifts'

// Sample menu for a 24x7 corporate canteen, laid out like a restaurant menu. Prices in rupees, GST-inclusive.
// `pop` = relative popularity, `q` = taste score used to simulate ratings (sample data only).
export type DishTag = 'spicy' | 'chef' | 'new' | 'healthy'

type Seed = {
  name: string
  cat: string
  price: number
  veg: boolean
  station: string
  prep: number
  cal: number
  shifts: ShiftKey[]
  emoji: string
  pop: number
  q: number
  desc: string
  tags: DishTag[]
}

const ALL: ShiftKey[] = ['breakfast', 'lunch', 'snacks', 'dinner', 'night']
const MEALS: ShiftKey[] = ['lunch', 'dinner']
const MEALS_N: ShiftKey[] = ['lunch', 'dinner', 'night']
const B: ShiftKey[] = ['breakfast']
const BN: ShiftKey[] = ['breakfast', 'night']
const DAYTIME: ShiftKey[] = ['lunch', 'snacks', 'dinner']
const EVENING: ShiftKey[] = ['snacks', 'dinner', 'night']
const LATE: ShiftKey[] = ['lunch', 'snacks', 'dinner', 'night']
const SNACK_N: ShiftKey[] = ['breakfast', 'snacks', 'night']

export const CATEGORIES = [
  { name: 'Breakfast', icon: '🍳' },
  { name: 'Soups', icon: '🥣' },
  { name: 'Starters', icon: '🍢' },
  { name: 'Main Course', icon: '🍛' },
  { name: 'Breads', icon: '🫓' },
  { name: 'Rice & Biryani', icon: '🍚' },
  { name: 'Thalis & Combos', icon: '🍱' },
  { name: 'Chinese', icon: '🥡' },
  { name: 'South Indian', icon: '🥞' },
  { name: 'Snacks & Chaat', icon: '🥟' },
  { name: 'Sandwiches & Burgers', icon: '🍔' },
  { name: 'Hot Beverages', icon: '☕' },
  { name: 'Cold Drinks & Shakes', icon: '🧋' },
  { name: 'Desserts', icon: '🍨' },
]

const d = (cat: string, name: string, price: number, veg: boolean, station: string, prep: number, cal: number, shifts: ShiftKey[], emoji: string, pop: number, q: number, desc: string, tags: DishTag[] = []): Seed => ({
  name, cat, price, veg, station, prep, cal, shifts, emoji, pop, q, desc, tags,
})
const V = true
const NV = false

export const DISHES: Seed[] = [
  d('Breakfast', 'Aloo Paratha with Curd', 50, V, 'tandoor', 8, 420, BN, '🫓', 9, 4.5, 'Two stuffed parathas, white butter, curd and pickle'),
  d('Breakfast', 'Paneer Paratha', 70, V, 'tandoor', 9, 480, BN, '🫓', 5, 4.4, 'Two paneer-stuffed parathas with curd'),
  d('Breakfast', 'Poha', 30, V, 'hot', 3, 250, B, '🍚', 8, 4.3, 'Indori poha with sev, peanuts and lemon', ['healthy']),
  d('Breakfast', 'Upma', 30, V, 'hot', 3, 230, B, '🥣', 4, 3.4, 'Rava upma with coconut chutney'),
  d('Breakfast', 'Chole Bhature', 70, V, 'hot', 7, 550, ['breakfast', 'lunch'], '🫓', 6, 4.6, 'Two bhature, Pindi chole, onion and pickle'),
  d('Breakfast', 'Bread Omelette', 45, NV, 'snacks', 6, 320, SNACK_N, '🍳', 7, 4.2, 'Two-egg masala omelette with toasted bread'),
  d('Breakfast', 'Boiled Eggs (2)', 25, NV, 'snacks', 2, 140, BN, '🥚', 4, 4.1, 'With salt and pepper', ['healthy']),
  d('Breakfast', 'Oats Porridge with Fruit', 50, V, 'snacks', 3, 210, B, '🥣', 2, 4.0, 'Rolled oats, milk, banana and honey', ['healthy']),

  d('Soups', 'Tomato Shorba', 50, V, 'hot', 3, 120, LATE, '🍅', 4, 4.2, 'Spiced tomato soup with cream'),
  d('Soups', 'Veg Manchow Soup', 60, V, 'chinese', 4, 150, LATE, '🍜', 5, 4.3, 'Hot and spicy, with crispy noodles', ['spicy']),
  d('Soups', 'Sweet Corn Soup', 60, V, 'chinese', 4, 160, LATE, '🌽', 4, 4.1, 'Creamy corn and vegetables'),
  d('Soups', 'Chicken Clear Soup', 80, NV, 'chinese', 5, 140, LATE, '🍲', 3, 4.2, 'Light broth with shredded chicken', ['healthy']),

  d('Starters', 'Paneer Tikka (6 pc)', 140, V, 'tandoor', 10, 380, DAYTIME, '🍢', 5, 4.5, 'Tandoor-grilled paneer, mint chutney', ['chef']),
  d('Starters', 'Hara Bhara Kebab (6 pc)', 100, V, 'snacks', 8, 300, DAYTIME, '🧆', 4, 4.1, 'Spinach and pea patties'),
  d('Starters', 'Crispy Corn', 110, V, 'chinese', 6, 330, EVENING, '🌽', 4, 4.2, 'Salt and pepper fried corn'),
  d('Starters', 'Veg Spring Rolls (4)', 100, V, 'chinese', 7, 320, EVENING, '🌯', 3, 4.0, 'Crisp rolls, sweet chilli dip'),
  d('Starters', 'Chicken Tikka (6 pc)', 170, NV, 'tandoor', 12, 400, DAYTIME, '🍗', 5, 4.6, 'Smoky tandoori chicken, onion rings'),
  d('Starters', 'Chicken 65', 150, NV, 'chinese', 9, 450, EVENING, '🌶️', 4, 4.4, 'Crisp fried chicken, curry leaves', ['spicy']),

  d('Main Course', 'Paneer Butter Masala', 140, V, 'hot', 7, 520, MEALS, '🍲', 5, 4.5, 'Paneer in rich tomato-butter gravy'),
  d('Main Course', 'Kadai Paneer', 140, V, 'hot', 7, 480, MEALS, '🍲', 4, 4.3, 'Paneer, capsicum, kadai masala', ['spicy']),
  d('Main Course', 'Dal Makhani', 110, V, 'hot', 4, 420, MEALS_N, '🍲', 6, 4.5, 'Slow-cooked black dal, cream and butter'),
  d('Main Course', 'Dal Tadka', 90, V, 'hot', 4, 300, MEALS_N, '🍲', 5, 4.2, 'Yellow dal with ghee-jeera tadka'),
  d('Main Course', 'Rajma Masala', 100, V, 'hot', 4, 340, MEALS_N, '🫘', 4, 4.4, 'Home-style Punjabi rajma'),
  d('Main Course', 'Mix Veg', 100, V, 'hot', 5, 260, MEALS, '🥘', 3, 3.8, 'Seasonal vegetables, dry masala', ['healthy']),
  d('Main Course', 'Butter Chicken', 180, NV, 'hot', 8, 560, MEALS, '🍗', 6, 4.7, 'Tandoori chicken in makhani gravy', ['chef']),
  d('Main Course', 'Chicken Curry (Home Style)', 160, NV, 'hot', 7, 480, MEALS_N, '🍛', 4, 4.3, 'Onion-tomato curry, like ghar ka'),
  d('Main Course', 'Egg Curry', 100, NV, 'hot', 5, 350, MEALS_N, '🥚', 3, 4.1, 'Two boiled eggs in masala gravy'),

  d('Breads', 'Tandoori Roti', 12, V, 'tandoor', 2, 120, MEALS, '🫓', 7, 4.0, 'Whole wheat, fresh from the tandoor'),
  d('Breads', 'Butter Roti', 15, V, 'tandoor', 2, 150, MEALS, '🫓', 5, 4.1, 'Tandoori roti with butter'),
  d('Breads', 'Butter Naan', 30, V, 'tandoor', 3, 260, MEALS, '🫓', 6, 4.2, 'Soft leavened naan, butter'),
  d('Breads', 'Garlic Naan', 40, V, 'tandoor', 3, 280, MEALS, '🫓', 4, 4.4, 'Naan with garlic and coriander'),
  d('Breads', 'Lachha Paratha', 35, V, 'tandoor', 4, 300, MEALS, '🫓', 3, 4.2, 'Flaky layered paratha'),

  d('Rice & Biryani', 'Steamed Rice', 50, V, 'hot', 1, 210, MEALS_N, '🍚', 4, 4.0, 'Plain basmati rice'),
  d('Rice & Biryani', 'Jeera Rice', 70, V, 'hot', 2, 260, MEALS_N, '🍚', 5, 4.2, 'Basmati tempered with cumin'),
  d('Rice & Biryani', 'Veg Dum Biryani', 110, V, 'hot', 5, 620, MEALS_N, '🍚', 6, 3.8, 'Vegetable dum biryani, boondi raita'),
  d('Rice & Biryani', 'Chicken Dum Biryani', 160, NV, 'hot', 6, 750, MEALS_N, '🍗', 9, 4.7, 'Hyderabadi dum biryani, raita and salan', ['chef']),
  d('Rice & Biryani', 'Egg Biryani', 130, NV, 'hot', 5, 640, MEALS_N, '🥚', 3, 4.2, 'Biryani rice with masala eggs'),
  d('Rice & Biryani', 'Curd Rice', 60, V, 'south', 2, 350, MEALS_N, '🍚', 3, 4.1, 'Tempered curd rice, pickle'),

  d('Thalis & Combos', 'Veg Thali', 120, V, 'hot', 4, 780, MEALS, '🍱', 10, 4.3, 'Dal, 2 sabzi, rice, 3 roti, salad, sweet'),
  d('Thalis & Combos', 'Special Paneer Thali', 160, V, 'hot', 5, 900, MEALS, '🍱', 4, 4.4, 'Paneer sabzi, dal makhani, rice, 2 naan, sweet'),
  d('Thalis & Combos', 'Non-Veg Thali', 180, NV, 'hot', 5, 920, MEALS, '🍱', 5, 4.5, 'Chicken curry, dal, rice, 3 roti, salad'),
  d('Thalis & Combos', 'Rajma Chawal Bowl', 80, V, 'hot', 3, 520, MEALS_N, '🍛', 7, 4.5, 'Rajma, jeera rice, onion and pickle'),
  d('Thalis & Combos', 'Chole Kulche', 70, V, 'hot', 4, 480, ['breakfast', 'lunch'], '🫓', 4, 4.3, 'Two kulche with spicy chole'),

  d('Chinese', 'Veg Hakka Noodles', 90, V, 'chinese', 6, 520, LATE, '🍜', 7, 4.1, 'Wok-tossed noodles and vegetables'),
  d('Chinese', 'Chicken Hakka Noodles', 120, NV, 'chinese', 7, 580, LATE, '🍜', 4, 4.3, 'Noodles with shredded chicken'),
  d('Chinese', 'Veg Fried Rice', 90, V, 'chinese', 6, 500, LATE, '🥡', 5, 4.0, 'Wok-fried rice, spring onion'),
  d('Chinese', 'Veg Manchurian Gravy', 110, V, 'chinese', 7, 420, LATE, '🥡', 5, 4.2, 'Veg balls in soy-garlic gravy'),
  d('Chinese', 'Chilli Paneer', 140, V, 'chinese', 7, 460, LATE, '🌶️', 5, 4.4, 'Paneer, peppers, chilli sauce', ['spicy']),
  d('Chinese', 'Chilli Chicken', 160, NV, 'chinese', 8, 480, LATE, '🌶️', 4, 4.5, 'Indo-Chinese dry chilli chicken', ['spicy']),
  d('Chinese', 'Veg Momos (8)', 70, V, 'chinese', 6, 320, EVENING, '🥟', 8, 4.3, 'Steamed, with red chilli chutney'),
  d('Chinese', 'Chicken Momos (8)', 90, NV, 'chinese', 6, 360, EVENING, '🥟', 5, 4.4, 'Steamed, with red chilli chutney'),

  d('South Indian', 'Plain Dosa', 50, V, 'south', 5, 300, ['breakfast', 'lunch', 'snacks', 'dinner'], '🥞', 3, 4.0, 'Crisp dosa, sambar and chutney'),
  d('South Indian', 'Masala Dosa', 70, V, 'south', 6, 390, ['breakfast', 'lunch', 'snacks', 'dinner'], '🥞', 8, 4.4, 'Crisp dosa, potato masala, sambar, chutney'),
  d('South Indian', 'Mysore Masala Dosa', 85, V, 'south', 7, 420, ['breakfast', 'lunch', 'snacks', 'dinner'], '🥞', 4, 4.5, 'Red chutney spread, potato masala', ['spicy']),
  d('South Indian', 'Idli Sambar (3)', 45, V, 'south', 3, 250, ['breakfast', 'lunch', 'night'], '🥣', 6, 4.1, 'Steamed idli, sambar, coconut chutney', ['healthy']),
  d('South Indian', 'Medu Vada (2)', 45, V, 'south', 4, 300, ['breakfast', 'snacks'], '🍩', 4, 3.9, 'Crispy lentil vada with sambar'),
  d('South Indian', 'Onion Uttapam', 70, V, 'south', 6, 380, ['breakfast', 'dinner'], '🥞', 3, 3.7, 'Thick uttapam, onion and chilli'),

  d('Snacks & Chaat', 'Samosa (2)', 30, V, 'snacks', 1, 300, SNACK_N, '🥟', 7, 4.1, 'Aloo samosa, tamarind chutney'),
  d('Snacks & Chaat', 'Vada Pav', 30, V, 'snacks', 2, 290, SNACK_N, '🍔', 7, 4.2, 'Mumbai style, dry garlic chutney'),
  d('Snacks & Chaat', 'Pav Bhaji', 80, V, 'hot', 5, 480, EVENING, '🍞', 6, 4.4, 'Two buttered pav, bhaji, onion'),
  d('Snacks & Chaat', 'Aloo Tikki Chaat', 60, V, 'snacks', 4, 350, ['snacks'], '🥔', 4, 4.3, 'Tikki, chole, curd and chutneys'),
  d('Snacks & Chaat', 'Papdi Chaat', 60, V, 'snacks', 3, 320, ['snacks'], '🥙', 3, 4.2, 'Crisp papdi, curd, sev, chutneys'),
  d('Snacks & Chaat', 'French Fries', 70, V, 'snacks', 5, 365, ['lunch', 'snacks', 'night'], '🍟', 6, 3.9, 'Salted or peri-peri'),
  d('Snacks & Chaat', 'Maggi Masala', 50, V, 'snacks', 4, 350, ['snacks', 'night'], '🍜', 9, 4.6, 'The night-shift favourite'),
  d('Snacks & Chaat', 'Cheese Maggi', 70, V, 'snacks', 5, 420, ['snacks', 'night'], '🧀', 4, 4.5, 'Maggi loaded with cheese', ['new']),

  d('Sandwiches & Burgers', 'Grilled Veg Sandwich', 60, V, 'snacks', 5, 330, ALL, '🥪', 8, 4.0, 'Cheese, veggies, green chutney'),
  d('Sandwiches & Burgers', 'Paneer Tikka Sandwich', 90, V, 'snacks', 6, 400, ALL, '🥪', 4, 4.3, 'Paneer tikka filling, grilled'),
  d('Sandwiches & Burgers', 'Chicken Club Sandwich', 110, NV, 'snacks', 6, 420, ALL, '🥪', 4, 4.2, 'Triple-decker with fries'),
  d('Sandwiches & Burgers', 'Veg Burger', 70, V, 'snacks', 5, 380, ALL, '🍔', 5, 4.0, 'Aloo-veg patty, mayo, lettuce'),
  d('Sandwiches & Burgers', 'Crispy Chicken Burger', 110, NV, 'snacks', 6, 450, ALL, '🍔', 4, 4.3, 'Crumb-fried chicken, spicy mayo', ['new']),

  d('Hot Beverages', 'Cutting Chai', 15, V, 'drinks', 1, 90, ALL, '☕', 12, 4.5, 'Adrak elaichi chai'),
  d('Hot Beverages', 'Masala Chai', 20, V, 'drinks', 2, 110, ALL, '☕', 6, 4.6, 'Full cup, house masala'),
  d('Hot Beverages', 'Filter Coffee', 30, V, 'drinks', 2, 110, ALL, '☕', 7, 4.4, 'South Indian decoction coffee'),
  d('Hot Beverages', 'Green Tea', 25, V, 'drinks', 1, 5, ALL, '🍵', 3, 4.1, 'With lemon and honey', ['healthy']),
  d('Hot Beverages', 'Hot Chocolate', 70, V, 'drinks', 3, 260, ALL, '🍫', 2, 4.3, 'Rich cocoa, whipped cream'),

  d('Cold Drinks & Shakes', 'Cold Coffee', 70, V, 'drinks', 3, 240, ALL, '🧋', 6, 4.3, 'Blended with ice cream'),
  d('Cold Drinks & Shakes', 'Masala Chaas', 30, V, 'drinks', 1, 60, DAYTIME, '🥛', 5, 4.2, 'Spiced buttermilk', ['healthy']),
  d('Cold Drinks & Shakes', 'Sweet Lassi', 50, V, 'drinks', 2, 220, DAYTIME, '🥛', 4, 4.4, 'Thick Punjabi lassi'),
  d('Cold Drinks & Shakes', 'Fresh Lime Soda', 40, V, 'drinks', 2, 90, ALL, '🍋', 4, 4.0, 'Sweet, salted or mixed'),
  d('Cold Drinks & Shakes', 'Mango Shake', 80, V, 'drinks', 3, 280, ALL, '🥭', 3, 4.4, 'Alphonso pulp, chilled milk'),
  d('Cold Drinks & Shakes', 'Oreo Shake', 100, V, 'drinks', 3, 420, ALL, '🥤', 3, 4.5, 'Oreo, ice cream, chocolate', ['new']),
  d('Cold Drinks & Shakes', 'Mineral Water 1L', 20, V, 'drinks', 0, 0, ALL, '💧', 5, 4.0, 'Sealed bottle'),

  d('Desserts', 'Gulab Jamun (2)', 40, V, 'hot', 1, 300, DAYTIME, '🍡', 4, 4.3, 'Warm, in rose syrup'),
  d('Desserts', 'Rasmalai (2)', 70, V, 'hot', 1, 280, DAYTIME, '🍮', 3, 4.5, 'Chilled, saffron milk'),
  d('Desserts', 'Moong Dal Halwa', 70, V, 'hot', 2, 380, DAYTIME, '🍯', 2, 4.4, 'Ghee-rich, with dry fruits'),
  d('Desserts', 'Brownie with Ice Cream', 100, V, 'snacks', 2, 450, DAYTIME, '🍫', 3, 4.6, 'Warm walnut brownie, vanilla scoop', ['chef']),
  d('Desserts', 'Ice Cream Cup', 40, V, 'drinks', 1, 200, ALL, '🍨', 3, 4.2, 'Vanilla, chocolate or butterscotch'),
  d('Desserts', 'Fresh Fruit Bowl', 60, V, 'snacks', 2, 140, ['breakfast', 'lunch', 'snacks'], '🍉', 3, 4.1, 'Seasonal cut fruit', ['healthy']),
]

const FIRST = ['Aarav', 'Riya', 'Vivaan', 'Ananya', 'Aditya', 'Isha', 'Kabir', 'Meera', 'Arjun', 'Saanvi', 'Rohan', 'Diya', 'Karan', 'Pooja', 'Rahul', 'Neha', 'Siddharth', 'Kavya', 'Yash', 'Tanvi', 'Manish', 'Sneha', 'Vikram', 'Nisha', 'Harsh', 'Priya', 'Aman', 'Simran', 'Deepak', 'Aisha', 'Nikhil', 'Shruti', 'Varun', 'Megha', 'Ankit', 'Jyoti', 'Gaurav', 'Ritika', 'Sahil', 'Payal', 'Imran', 'Fatima', 'Joseph', 'Sara', 'Tenzin', 'Lakshmi', 'Suresh', 'Divya']
const LAST = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Khan', 'Iyer', 'Nair', 'Reddy', 'Patel', 'Mehta', 'Joshi', 'Chauhan', 'Rathore', 'Agarwal', 'Das', 'Bose', 'Kapoor', 'Malhotra', 'Saxena', "D'Souza", 'Menon', 'Yadav', 'Mishra', 'Bhatt']

export function employeeNames(count: number, rand: () => number) {
  const seen = new Set<string>()
  const out: string[] = []
  while (out.length < count) {
    const name = `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`
    if (!seen.has(name)) {
      seen.add(name)
      out.push(name)
    }
  }
  return out
}

// Orders per hour of the day (IST) for a 24x7 office: breakfast, lunch, tea, dinner and a night-shift bump.
export const HOURLY = [6, 6, 7, 6, 4, 3, 4, 7, 12, 14, 10, 8, 16, 20, 16, 9, 10, 12, 9, 10, 14, 13, 9, 7]
