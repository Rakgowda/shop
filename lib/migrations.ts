// Applied in order, once each. Never edit a step that has shipped: add a new one.
export const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      shop_name TEXT NOT NULL,
      currency TEXT NOT NULL,
      timezone TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      expires_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS password_resets (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      sku TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      buy_price INTEGER NOT NULL,
      sell_price INTEGER NOT NULL,
      low_stock INTEGER NOT NULL,
      notes TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      kind TEXT NOT NULL CHECK (kind IN ('buy', 'sell')),
      qty INTEGER NOT NULL CHECK (qty > 0),
      price INTEGER NOT NULL CHECK (price >= 0),
      party TEXT NOT NULL,
      note TEXT NOT NULL,
      date TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS products_user ON products (user_id)`,
    `CREATE INDEX IF NOT EXISTS entries_product ON entries (product_id)`,
    `CREATE INDEX IF NOT EXISTS entries_user_date ON entries (user_id, date)`,
  ],
  [
    // Staff accounts point at their shop's owner. Owners have no owner_id.
    "ALTER TABLE users ADD COLUMN owner_id INTEGER REFERENCES users(id)",
    "ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN address TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN tax_number TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products RENAME COLUMN user_id TO shop_id",
    "ALTER TABLE products ADD COLUMN barcode TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN tax_rate INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE products ADD COLUMN archived INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE products ADD COLUMN photo INTEGER NOT NULL DEFAULT 0",
    `CREATE TABLE photos (
      product_id INTEGER PRIMARY KEY REFERENCES products(id),
      data BLOB NOT NULL
    )`,
    `CREATE TABLE parties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK (kind IN ('customer', 'supplier')),
      name TEXT NOT NULL COLLATE NOCASE,
      phone TEXT NOT NULL DEFAULT '',
      UNIQUE (shop_id, kind, name)
    )`,
    `CREATE TABLE bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK (kind IN ('sell', 'buy', 'return', 'damage')),
      number INTEGER NOT NULL,
      party_id INTEGER REFERENCES parties(id),
      date TEXT NOT NULL,
      note TEXT NOT NULL,
      total INTEGER NOT NULL,
      paid INTEGER NOT NULL CHECK (paid BETWEEN 0 AND total),
      created_by INTEGER,
      UNIQUE (shop_id, kind, number)
    )`,
    // Prices include tax. tax is the part of total that is tax.
    `CREATE TABLE lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL REFERENCES bills(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      qty INTEGER NOT NULL CHECK (qty > 0),
      price INTEGER NOT NULL CHECK (price >= 0),
      total INTEGER NOT NULL,
      tax_rate INTEGER NOT NULL,
      tax INTEGER NOT NULL,
      expiry TEXT
    )`,
    `CREATE TABLE payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      party_id INTEGER NOT NULL REFERENCES parties(id),
      amount INTEGER NOT NULL CHECK (amount > 0),
      date TEXT NOT NULL,
      note TEXT NOT NULL
    )`,
    `CREATE TABLE expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES users(id),
      category TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount > 0),
      date TEXT NOT NULL,
      note TEXT NOT NULL
    )`,
    `CREATE TABLE attempts (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    )`,
    // Each old entry becomes a fully paid bill with one line.
    `INSERT OR IGNORE INTO parties (shop_id, kind, name)
      SELECT user_id, CASE kind WHEN 'buy' THEN 'supplier' ELSE 'customer' END, party
      FROM entries WHERE party <> '' ORDER BY id`,
    `INSERT INTO bills (id, shop_id, kind, number, party_id, date, note, total, paid, created_by)
      SELECT e.id, e.user_id, e.kind,
        ROW_NUMBER() OVER (PARTITION BY e.user_id, e.kind ORDER BY e.id),
        (SELECT p.id FROM parties p WHERE p.shop_id = e.user_id AND p.name = e.party
          AND p.kind = CASE e.kind WHEN 'buy' THEN 'supplier' ELSE 'customer' END),
        e.date, e.note,
        CAST(ROUND(e.qty * e.price / 1000.0) AS INTEGER),
        CAST(ROUND(e.qty * e.price / 1000.0) AS INTEGER),
        e.user_id
      FROM entries e`,
    `INSERT INTO lines (bill_id, product_id, qty, price, total, tax_rate, tax)
      SELECT id, product_id, qty, price, CAST(ROUND(qty * price / 1000.0) AS INTEGER), 0, 0
      FROM entries ORDER BY id`,
    "DROP TABLE entries",
    "CREATE INDEX products_shop ON products (shop_id)",
    "CREATE INDEX bills_shop_date ON bills (shop_id, date)",
    "CREATE INDEX bills_party ON bills (party_id)",
    "CREATE INDEX lines_bill ON lines (bill_id)",
    "CREATE INDEX lines_product ON lines (product_id)",
    "CREATE INDEX payments_party ON payments (party_id)",
    "CREATE INDEX expenses_shop_date ON expenses (shop_id, date)",
  ],
  [
    // 1 when line prices were typed without tax. Totals include tax either way.
    "ALTER TABLE bills ADD COLUMN tax_added INTEGER NOT NULL DEFAULT 0",
  ],
  [
    "ALTER TABLE users ADD COLUMN upi_id TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN hsn TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE parties ADD COLUMN tax_number TEXT NOT NULL DEFAULT ''",
    // Money off the line itself, and off the whole bill. Totals are after both.
    "ALTER TABLE lines ADD COLUMN discount INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE bills ADD COLUMN discount INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE lines ADD COLUMN hsn TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE bills ADD COLUMN party_tax_number TEXT NOT NULL DEFAULT ''",
    // GST code of the other party's state, or '' when it's the shop's own state.
    "ALTER TABLE bills ADD COLUMN state_code TEXT NOT NULL DEFAULT ''",
    // How money changed hands. '' on entries from before this was recorded.
    "ALTER TABLE bills ADD COLUMN method TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE payments ADD COLUMN method TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE expenses ADD COLUMN method TEXT NOT NULL DEFAULT ''",
    // `opening` only counts for a shop's first closing. Later ones start from
    // what the closing before left in the drawer: counted minus taken.
    `CREATE TABLE closings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES users(id),
      date TEXT NOT NULL,
      opening INTEGER NOT NULL CHECK (opening >= 0),
      counted INTEGER NOT NULL CHECK (counted >= 0),
      taken INTEGER NOT NULL CHECK (taken BETWEEN 0 AND counted),
      note TEXT NOT NULL,
      UNIQUE (shop_id, date)
    )`,
  ],
  [
    // Weights of the bags that make up `qty`, in thousandths with spaces between,
    // as they were on the scale. `bag_tare` is one empty bag, taken off each.
    "ALTER TABLE lines ADD COLUMN bags TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE lines ADD COLUMN bag_tare INTEGER NOT NULL DEFAULT 0",
  ],
  [
    // One empty bag of this product, filled in when weighing starts. 0 when not set.
    "ALTER TABLE products ADD COLUMN bag_tare INTEGER NOT NULL DEFAULT 0",
  ],
  [
    // 1 for a staff account with the manager role. Means nothing on an owner's account.
    "ALTER TABLE users ADD COLUMN manager INTEGER NOT NULL DEFAULT 0",
  ],
];
