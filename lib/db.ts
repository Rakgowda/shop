import "server-only";
import { mkdirSync } from "node:fs";
import { createClient, type Client, type InArgs } from "@libsql/client";

const SCHEMA = [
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
];

async function connect(): Promise<Client> {
  let url = process.env.DATABASE_URL;
  if (!url) {
    mkdirSync("data", { recursive: true });
    url = "file:data/shop.db";
  }
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  await client.batch(SCHEMA, "write");
  return client;
}

// Kept on globalThis so dev hot reloads reuse one connection.
const store = globalThis as unknown as { shopDb?: Promise<Client> };

export function db(): Promise<Client> {
  store.shopDb ??= connect().catch((error) => {
    store.shopDb = undefined;
    throw error;
  });
  return store.shopDb;
}

export async function run(sql: string, args: InArgs = []) {
  return (await db()).execute({ sql, args });
}

export async function all<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const { rows } = await run(sql, args);
  // Plain objects, so rows can be passed to client components.
  return rows.map((row) => ({ ...row })) as T[];
}
