import "server-only";
import type { Transaction } from "@libsql/client";
import { batchesLeft, type Movement } from "./batches";
import { all } from "./db";
import { addDays, bucketOf, bucketsBetween, type Group } from "./format";
import type { Bill, Kind, Line, Party, Product } from "./types";

// Returns count as negative sales. Damaged goods leave stock but earn nothing.
const SUMS = `
  SUM(CASE b.kind WHEN 'buy' THEN l.qty ELSE 0 END) AS bought,
  SUM(CASE b.kind WHEN 'sell' THEN l.qty WHEN 'return' THEN -l.qty ELSE 0 END) AS sold,
  SUM(CASE b.kind WHEN 'damage' THEN l.qty ELSE 0 END) AS damaged,
  SUM(CASE b.kind WHEN 'buy' THEN l.total ELSE 0 END) AS spent,
  SUM(CASE b.kind WHEN 'buy' THEN l.tax ELSE 0 END) AS tax_paid,
  SUM(CASE b.kind WHEN 'sell' THEN l.total WHEN 'return' THEN -l.total ELSE 0 END) AS earned,
  SUM(CASE b.kind WHEN 'sell' THEN l.tax WHEN 'return' THEN -l.tax ELSE 0 END) AS tax_charged`;

const LINES = "FROM lines l JOIN bills b ON b.id = l.bill_id WHERE b.shop_id = :shop";
/** Sums to select, up to and including the WHERE that limits them to `:shop`. */
export const SUMMED_LINES = `${SUMS} ${LINES}`;
const ALL_TIME = `SELECT l.product_id, ${SUMS} ${LINES} GROUP BY l.product_id`;

const PRODUCTS = `
  SELECT p.*,
    COALESCE(t.bought - t.sold - t.damaged, 0) AS stock,
    COALESCE(t.sold, 0) AS sold,
    COALESCE(t.spent, 0) AS spent,
    COALESCE(t.earned, 0) AS earned,
    COALESCE(t.earned - t.tax_charged
      - (t.sold + t.damaged) * (t.spent - t.tax_paid) * 1.0 / t.bought, 0) AS profit
  FROM products p LEFT JOIN (${ALL_TIME}) t ON t.product_id = p.id
  WHERE p.shop_id = :shop`;

// Typed characters are matched literally, not as LIKE wildcards.
const like = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export function listProducts(shop: number, search = "", archived = false) {
  return all<Product>(
    `${PRODUCTS} AND p.archived = :archived AND (p.name LIKE :q ESCAPE '\\' OR p.sku LIKE :q ESCAPE '\\'
       OR p.category LIKE :q ESCAPE '\\' OR p.barcode LIKE :q ESCAPE '\\')
     ORDER BY p.name COLLATE NOCASE`,
    { shop, q: like(search), archived: archived ? 1 : 0 },
  );
}

export async function getProduct(shop: number, id: number): Promise<Product | undefined> {
  return (await all<Product>(`${PRODUCTS} AND p.id = :id`, { shop, id }))[0];
}

export type BillFilter = {
  id?: number;
  product?: number;
  party?: number;
  kinds?: Kind[];
  from?: string;
  to?: string;
};

export async function listBills(shop: number, filter: BillFilter, limit: number, offset = 0) {
  const bills = await all<Omit<Bill, "lines">>(
    `SELECT b.id, b.kind, b.number, b.date, b.note, b.tax_added, b.discount, b.method,
       b.state_code, b.party_tax_number, b.total, b.paid, b.party_id,
       COALESCE(p.name, '') AS party, COALESCE(p.phone, '') AS party_phone,
       COALESCE(u.name, '') AS created_by
     FROM bills b LEFT JOIN parties p ON p.id = b.party_id LEFT JOIN users u ON u.id = b.created_by
     WHERE b.shop_id = :shop
       AND (:id IS NULL OR b.id = :id)
       AND (:party IS NULL OR b.party_id = :party)
       AND (:product IS NULL OR b.id IN (SELECT bill_id FROM lines WHERE product_id = :product))
       AND (:kinds IS NULL OR b.kind IN (SELECT value FROM json_each(:kinds)))
       AND (:from IS NULL OR b.date >= :from)
       AND (:to IS NULL OR b.date <= :to)
     ORDER BY b.date DESC, b.id DESC LIMIT :limit OFFSET :offset`,
    {
      shop,
      id: filter.id ?? null,
      party: filter.party ?? null,
      product: filter.product ?? null,
      kinds: filter.kinds ? JSON.stringify(filter.kinds) : null,
      from: filter.from ?? null,
      to: filter.to ?? null,
      limit,
      offset,
    },
  );
  const lines = await all<Line>(
    `SELECT l.*, p.name AS product, p.unit FROM lines l JOIN products p ON p.id = l.product_id
     WHERE l.bill_id IN (SELECT value FROM json_each(?)) ORDER BY l.id`,
    [JSON.stringify(bills.map((bill) => bill.id))],
  );
  const byBill = Map.groupBy(lines, (line) => line.bill_id);
  return bills.map((bill): Bill => ({ ...bill, lines: byBill.get(bill.id) ?? [] }));
}

const PARTIES = `
  SELECT p.id, p.kind, p.name, p.phone, p.tax_number,
    COALESCE((SELECT SUM(CASE kind WHEN 'return' THEN paid - total ELSE total - paid END)
      FROM bills WHERE party_id = p.id), 0)
    - COALESCE((SELECT SUM(amount) FROM payments WHERE party_id = p.id), 0) AS balance
  FROM parties p WHERE p.shop_id = :shop`;

export function listParties(shop: number) {
  return all<Party>(`SELECT * FROM (${PARTIES}) ORDER BY balance = 0, name`, { shop });
}

export async function getParty(shop: number, id: number, tx?: Transaction) {
  return (await all<Party>(`${PARTIES} AND p.id = :id`, { shop, id }, tx))[0] as Party | undefined;
}

export type Payment = { id: number; amount: number; date: string; note: string; method: string };

export const listPayments = (party: number) =>
  all<Payment>(
    "SELECT id, amount, date, note, method FROM payments WHERE party_id = ? ORDER BY date DESC, id DESC",
    [party],
  );

export type Expense = { id: number; category: string; amount: number; date: string; note: string; method: string };

export const listExpenses = (shop: number, from: string, to: string) =>
  all<Expense>(
    `SELECT id, category, amount, date, note, method FROM expenses
     WHERE shop_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC, id DESC`,
    [shop, from, to],
  );

export type Expiring = { product_id: number; name: string; unit: string; qty: number; expiry: string };

/** Stock that expires by `until`, soonest first. */
export async function listExpiring(shop: number, until: string): Promise<Expiring[]> {
  const rows = await all<Movement & { product_id: number; name: string; unit: string }>(
    `SELECT l.product_id, p.name, p.unit, b.kind, b.date, l.qty, l.expiry
     FROM lines l JOIN bills b ON b.id = l.bill_id JOIN products p ON p.id = l.product_id
     WHERE p.shop_id = :shop AND p.archived = 0
       AND p.id IN (SELECT product_id FROM lines WHERE expiry <= :until)
     ORDER BY b.date, b.id, l.id`,
    { shop, until },
  );
  return [...Map.groupBy(rows, (row) => row.product_id)]
    .flatMap(([product_id, movements]) =>
      batchesLeft(movements).flatMap(({ qty, expiry }) =>
        expiry && expiry <= until
          ? [{ product_id, name: movements[0].name, unit: movements[0].unit, qty, expiry }]
          : [],
      ),
    )
    .sort((a, b) => a.expiry.localeCompare(b.expiry));
}

const ZERO = { earned: 0, spent: 0, expenses: 0, taxCharged: 0, taxPaid: 0, damage: 0, profit: 0 };
export type Totals = typeof ZERO;
export type ProductTotals = {
  id: number; name: string; unit: string;
  bought: number; spent: number; sold: number; earned: number; damaged: number; profit: number;
};

export async function report(shop: number, from: string, to: string, group: Group) {
  const [rows, expenses] = await Promise.all([
    all<{
      date: string;
      product_id: number;
      name: string;
      unit: string;
      bought: number;
      sold: number;
      damaged: number;
      spent: number;
      earned: number;
      tax_paid: number;
      tax_charged: number;
      unit_cost: number;
    }>(
      `SELECT m.*, p.name, p.unit, COALESCE((t.spent - t.tax_paid) * 1.0 / t.bought, 0) AS unit_cost
       FROM (SELECT b.date, l.product_id, ${SUMS} ${LINES} AND b.date BETWEEN :from AND :to
             GROUP BY b.date, l.product_id) m
       JOIN (${ALL_TIME}) t ON t.product_id = m.product_id
       JOIN products p ON p.id = m.product_id`,
      { shop, from, to },
    ),
    listExpenses(shop, from, to),
  ]);

  const totals: Totals = { ...ZERO };
  const series = new Map(
    bucketsBetween(from, to, group).map((bucket) => [bucket, { bucket, ...ZERO }]),
  );
  const products = new Map<number, ProductTotals>();
  const add = (date: string, change: Partial<Totals>) => {
    for (const target of [totals, series.get(bucketOf(date, group))!])
      for (const key of Object.keys(change) as (keyof Totals)[]) target[key] += change[key]!;
  };

  for (const row of rows) {
    const damage = row.damaged * row.unit_cost;
    const margin = row.earned - row.tax_charged - row.sold * row.unit_cost;
    add(row.date, {
      earned: row.earned,
      spent: row.spent,
      taxCharged: row.tax_charged,
      taxPaid: row.tax_paid,
      damage,
      profit: margin - damage,
    });
    const product = products.get(row.product_id) ?? {
      id: row.product_id, name: row.name, unit: row.unit,
      bought: 0, spent: 0, sold: 0, earned: 0, damaged: 0, profit: 0,
    };
    product.bought += row.bought;
    product.spent += row.spent;
    product.sold += row.sold;
    product.earned += row.earned;
    product.damaged += row.damaged;
    product.profit += margin - damage;
    products.set(row.product_id, product);
  }
  for (const { date, amount } of expenses) add(date, { expenses: amount, profit: -amount });

  return { totals, series: [...series.values()], products: [...products.values()] };
}

export const monthRange = (date: string) => ({ from: `${date.slice(0, 7)}-01`, to: date });
export const soon = (date: string) => addDays(date, 30);
