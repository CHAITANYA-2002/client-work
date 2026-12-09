// All money is stored in paise (integer). All prices are GST-inclusive.
export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT '🍽️',
    sort INT NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS dishes (
    id SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES categories(id),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    emoji TEXT NOT NULL DEFAULT '🍽️',
    price INT NOT NULL,
    veg BOOLEAN NOT NULL DEFAULT TRUE,
    station TEXT NOT NULL DEFAULT 'hot',
    prep_min INT NOT NULL DEFAULT 5,
    calories INT NOT NULL DEFAULT 0,
    shifts TEXT[] NOT NULL DEFAULT ARRAY['breakfast','lunch','snacks','dinner','night'],
    available BOOLEAN NOT NULL DEFAULT TRUE,
    stock INT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE dishes ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}'`,
  `CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    emp_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    dept TEXT NOT NULL DEFAULT 'Guest',
    phone TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'employee',
    wallet INT NOT NULL DEFAULT 0,
    credit_limit INT NOT NULL DEFAULT 0,
    pin_hash TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    token INT NOT NULL,
    day TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    customer_id INT REFERENCES customers(id),
    channel TEXT NOT NULL DEFAULT 'counter',
    status TEXT NOT NULL DEFAULT 'new',
    total INT NOT NULL,
    discount INT NOT NULL DEFAULT 0,
    payment_mode TEXT NOT NULL,
    paid BOOLEAN NOT NULL DEFAULT TRUE,
    note TEXT NOT NULL DEFAULT '',
    started_at TIMESTAMPTZ,
    ready_at TIMESTAMPTZ,
    collected_at TIMESTAMPTZ,
    rating INT,
    simulated BOOLEAN NOT NULL DEFAULT FALSE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS orders_day_token_idx ON orders (day, token)`,
  `CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status)`,
  `CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders (customer_id)`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    dish_id INT NOT NULL REFERENCES dishes(id),
    name TEXT NOT NULL,
    price INT NOT NULL,
    qty INT NOT NULL,
    station TEXT NOT NULL,
    done BOOLEAN NOT NULL DEFAULT FALSE
  )`,
  `CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id)`,
  `CREATE INDEX IF NOT EXISTS order_items_dish_idx ON order_items (dish_id)`,
  `CREATE TABLE IF NOT EXISTS wallet_txns (
    id SERIAL PRIMARY KEY,
    customer_id INT NOT NULL REFERENCES customers(id),
    amount INT NOT NULL,
    kind TEXT NOT NULL,
    order_id INT,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS wallet_txns_customer_idx ON wallet_txns (customer_id)`,
  // Phones that asked to be told when their order is ready (Web Push).
  `CREATE TABLE IF NOT EXISTS push_subs (
    id SERIAL PRIMARY KEY,
    customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    endpoint TEXT UNIQUE NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS push_subs_customer_idx ON push_subs (customer_id)`,
]

export const TABLES = ['push_subs', 'wallet_txns', 'order_items', 'orders', 'customers', 'dishes', 'categories', 'settings']
