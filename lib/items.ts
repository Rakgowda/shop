import "server-only";
import { all } from "./db";
import { isDate, monthStart } from "./format";
import { SUMMED_LINES } from "./queries";

export type ItemFilter = { from: string; to: string; product?: number; category: string };
export type Item = {
  id: number;
  name: string;
  unit: string;
  bought: number;
  bags_bought: number;
  spent: number;
  sold: number;
  bags_sold: number;
  earned: number;
  damaged: number;
  stock: number;
};

/** Reads the filters from the address, so the page and its download always agree. This month if no dates are given. */
export function readItemFilter(get: (name: string) => unknown, today: string): ItemFilter {
  const date = (name: string, otherwise: string) => {
    const value = get(name);
    return typeof value === "string" && isDate(value) && value <= today ? value : otherwise;
  };
  const [from, to] = [date("from", monthStart(today)), date("to", today)].sort();
  const product = get("product");
  const category = get("category");
  return {
    from,
    to,
    product: typeof product === "string" && /^\d{1,9}$/.test(product) ? Number(product) : undefined,
    category: typeof category === "string" ? category : "",
  };
}

// Weights are stored with one space between them.
const BAGS = "CASE WHEN l.bags = '' THEN 0 ELSE LENGTH(l.bags) - LENGTH(REPLACE(l.bags, ' ', '')) + 1 END";

/** Adds up each unit separately: kilos and pieces don't mix. */
export function byUnit<Key extends "bought" | "sold" | "damaged">(
  items: ({ unit: string } & Record<Key, number>)[], key: Key,
) {
  const units = new Map<string, { unit: string; qty: number }>();
  for (const item of items) {
    const name = item.unit.toLowerCase();
    const sum = units.get(name) ?? { unit: item.unit, qty: 0 };
    sum.qty += item[key];
    units.set(name, sum);
  }
  return [...units.values()].filter(({ qty }) => qty);
}

/** What was bought and sold of each item in the period. Removed products are included if they had entries. */
export function listItems(shop: number, { from, to, product, category }: ItemFilter) {
  return all<Item>(
    `SELECT p.id, p.name, p.unit, m.bought, m.spent, m.sold, m.earned, m.damaged, m.bags_bought, m.bags_sold,
       (SELECT SUM(CASE WHEN b.kind IN ('buy', 'return') THEN l.qty ELSE -l.qty END)
        FROM lines l JOIN bills b ON b.id = l.bill_id WHERE l.product_id = p.id) AS stock
     FROM (SELECT l.product_id,
             SUM(CASE b.kind WHEN 'buy' THEN ${BAGS} ELSE 0 END) AS bags_bought,
             SUM(CASE b.kind WHEN 'sell' THEN ${BAGS} WHEN 'return' THEN -(${BAGS}) ELSE 0 END) AS bags_sold,
             ${SUMMED_LINES} AND b.date BETWEEN :from AND :to
           GROUP BY l.product_id) m
     JOIN products p ON p.id = m.product_id
     WHERE (:product IS NULL OR p.id = :product) AND (:category = '' OR p.category = :category COLLATE NOCASE)
     ORDER BY p.name COLLATE NOCASE`,
    { shop, from, to, product: product ?? null, category },
  );
}
