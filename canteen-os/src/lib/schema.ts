// All money is stored in paise (integer). All prices are GST-inclusive.
export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB NOT NULL)`,
  // Each canteen location. Menu, orders, tokens and grocery stock belong to one outlet; employees and
  // their wallet are shared by all of them. pins holds this outlet's counter and kitchen PIN hashes.
  `CREATE TABLE IF NOT EXISTS outlets (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    site TEXT NOT NULL DEFAULT '',
    upi TEXT NOT NULL DEFAULT '',
    fssai TEXT NOT NULL DEFAULT '',
    pins JSONB NOT NULL DEFAULT '{}',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    sort INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Databases from before outlets existed: everything they hold becomes outlet 1.
  `INSERT INTO outlets (id, name) VALUES (1, 'Main canteen') ON CONFLICT (id) DO NOTHING`,
  `SELECT setval(pg_get_serial_sequence('outlets','id'), GREATEST((SELECT MAX(id) FROM outlets), 1))`,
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
  // Grocery and raw-material stock: what the canteen buys, uses and wastes.
  `CREATE TABLE IF NOT EXISTS stock_items (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    category TEXT NOT NULL,
    qty NUMERIC(12,3) NOT NULL DEFAULT 0,
    min_qty NUMERIC(12,3) NOT NULL DEFAULT 0,
    last_rate INT NOT NULL DEFAULT 0,
    vendor TEXT NOT NULL DEFAULT '',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE stock_items ADD COLUMN IF NOT EXISTS outlet_id INT NOT NULL DEFAULT 1 REFERENCES outlets(id)`,
  `DROP INDEX IF EXISTS stock_items_name_idx`,
  `CREATE UNIQUE INDEX IF NOT EXISTS stock_items_outlet_name_idx ON stock_items (outlet_id, lower(name))`,
  // One row per supplier bill; its lines are the purchase rows in stock_moves.
  `CREATE TABLE IF NOT EXISTS purchases (
    id SERIAL PRIMARY KEY,
    day TEXT NOT NULL,
    vendor TEXT NOT NULL,
    bill_no TEXT NOT NULL DEFAULT '',
    total INT NOT NULL,
    paid BOOLEAN NOT NULL DEFAULT TRUE,
    paid_at TIMESTAMPTZ,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE purchases ADD COLUMN IF NOT EXISTS outlet_id INT NOT NULL DEFAULT 1 REFERENCES outlets(id)`,
  `CREATE INDEX IF NOT EXISTS purchases_day_idx ON purchases (day)`,
  // Every change to stock: + for purchases, - for kitchen use and waste, either way for a stock count.
  `CREATE TABLE IF NOT EXISTS stock_moves (
    id SERIAL PRIMARY KEY,
    item_id INT NOT NULL REFERENCES stock_items(id),
    kind TEXT NOT NULL,
    qty NUMERIC(12,3) NOT NULL,
    rate INT NOT NULL DEFAULT 0,
    amount INT NOT NULL DEFAULT 0,
    purchase_id INT REFERENCES purchases(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS stock_moves_item_idx ON stock_moves (item_id)`,
  `CREATE INDEX IF NOT EXISTS stock_moves_day_idx ON stock_moves (day)`,
  // Outlet columns for the menu and orders (added after the fact, so older databases get them too).
  `ALTER TABLE categories ADD COLUMN IF NOT EXISTS outlet_id INT NOT NULL DEFAULT 1 REFERENCES outlets(id)`,
  `ALTER TABLE dishes ADD COLUMN IF NOT EXISTS outlet_id INT NOT NULL DEFAULT 1 REFERENCES outlets(id)`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS outlet_id INT NOT NULL DEFAULT 1 REFERENCES outlets(id)`,
  // Token numbers restart every day at every outlet.
  `DROP INDEX IF EXISTS orders_day_token_idx`,
  `CREATE UNIQUE INDEX IF NOT EXISTS orders_outlet_token_idx ON orders (outlet_id, day, token)`,
  `CREATE INDEX IF NOT EXISTS orders_outlet_day_idx ON orders (outlet_id, day)`,
  `CREATE INDEX IF NOT EXISTS dishes_outlet_idx ON dishes (outlet_id)`,
]

export const TABLES = ['stock_moves', 'purchases', 'stock_items', 'push_subs', 'wallet_txns', 'order_items', 'orders', 'customers', 'dishes', 'categories', 'outlets', 'settings']
