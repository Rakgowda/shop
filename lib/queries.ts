import "server-only";
import { all } from "./db";

export type Product = {
  id: number;
  name: string;
  sku: string;
  category: string;
  unit: string;
  buy_price: number;
  sell_price: number;
  low_stock: number;
  notes: string;
  stock: number;
  sold: number;
  spent: number;
  earned: number;
  /** Earnings minus the average buying cost of what was sold. */
  profit: number;
};

export type Entry = {
  id: number;
  product_id: number;
  product: string;
  unit: string;
  kind: "buy" | "sell";
  qty: number;
  price: number;
  party: string;
  note: string;
  date: string;
};

const TOTALS = `
  SELECT product_id,
    SUM(CASE WHEN kind = 'buy' THEN qty ELSE 0 END) AS bought,
    SUM(CASE WHEN kind = 'sell' THEN qty ELSE 0 END) AS sold,
    SUM(CASE WHEN kind = 'buy' THEN ROUND(qty * price / 1000.0) ELSE 0 END) AS spent,
    SUM(CASE WHEN kind = 'sell' THEN ROUND(qty * price / 1000.0) ELSE 0 END) AS earned
  FROM entries WHERE user_id = :user`;

const PRODUCTS = `
  SELECT p.id, p.name, p.sku, p.category, p.unit, p.buy_price, p.sell_price, p.low_stock, p.notes,
    COALESCE(t.bought - t.sold, 0) AS stock,
    COALESCE(t.sold, 0) AS sold,
    COALESCE(t.spent, 0) AS spent,
    COALESCE(t.earned, 0) AS earned,
    COALESCE(t.earned - t.sold * t.spent / t.bought, 0) AS profit
  FROM products p LEFT JOIN (${TOTALS} GROUP BY product_id) t ON t.product_id = p.id
  WHERE p.user_id = :user`;

// Typed characters are matched literally, not as LIKE wildcards.
const like = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export function listProducts(user: number, search = "") {
  return all<Product>(
    `${PRODUCTS} AND (p.name LIKE :q ESCAPE '\\' OR p.sku LIKE :q ESCAPE '\\' OR p.category LIKE :q ESCAPE '\\')
     ORDER BY p.name COLLATE NOCASE`,
    { user, q: like(search) },
  );
}

export async function getProduct(user: number, id: number): Promise<Product | undefined> {
  return (await all<Product>(`${PRODUCTS} AND p.id = :id`, { user, id }))[0];
}

export type EntryFilter = { product?: number; kind?: string; from?: string; to?: string };

export function listEntries(user: number, filter: EntryFilter, limit: number, offset = 0) {
  return all<Entry>(
    `SELECT e.id, e.product_id, p.name AS product, p.unit, e.kind, e.qty, e.price, e.party, e.note, e.date
     FROM entries e JOIN products p ON p.id = e.product_id
     WHERE e.user_id = :user
       AND (:product IS NULL OR e.product_id = :product)
       AND (:kind IS NULL OR e.kind = :kind)
       AND (:from IS NULL OR e.date >= :from)
       AND (:to IS NULL OR e.date <= :to)
     ORDER BY e.date DESC, e.id DESC LIMIT :limit OFFSET :offset`,
    {
      user,
      product: filter.product ?? null,
      kind: filter.kind ?? null,
      from: filter.from ?? null,
      to: filter.to ?? null,
      limit,
      offset,
    },
  );
}

export async function totalsSince(user: number, from: string) {
  const [row] = await all<{ spent: number; earned: number; profit: number }>(
    `SELECT COALESCE(SUM(m.spent), 0) AS spent, COALESCE(SUM(m.earned), 0) AS earned,
       COALESCE(SUM(m.earned - COALESCE(m.sold * t.spent / t.bought, 0)), 0) AS profit
     FROM (${TOTALS} AND date >= :from GROUP BY product_id) m
     JOIN (${TOTALS} GROUP BY product_id) t ON t.product_id = m.product_id`,
    { user, from },
  );
  return row;
}
