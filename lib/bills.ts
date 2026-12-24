import "server-only";
import type { Transaction } from "@libsql/client";
import { all, Problem } from "./db";
import { lineAmounts, quantity } from "./format";
import type { Kind, User } from "./types";

export type LineInput = { productId: number; qty: number; price: number; expiry: string | null };

export type BillInput = {
  kind: Kind;
  date: string;
  note: string;
  party: string;
  /** "full" follows the total, whatever it comes to. */
  paid: number | "full";
  /** Prices were typed without tax, so it goes on top. */
  taxAdded: boolean;
  lines: LineInput[];
};

const idList = (ids: Iterable<number>) => JSON.stringify([...ids]);

async function partyId(tx: Transaction, shop: number, kind: Kind, name: string) {
  if (!name || kind === "damage") return null;
  const [row] = await all<{ id: number }>(
    `INSERT INTO parties (shop_id, kind, name) VALUES (?, ?, ?)
     ON CONFLICT (shop_id, kind, name) DO UPDATE SET name = parties.name RETURNING id`,
    [shop, kind === "buy" ? "supplier" : "customer", name],
    tx,
  );
  return row.id;
}

/** Creates a bill, or replaces the contents of bill `id`. */
export async function saveBill(tx: Transaction, user: User, input: BillInput, id?: number) {
  const shop = user.shop_id;
  const productIds = new Set(input.lines.map((line) => line.productId));
  const rates = new Map(
    (
      await all<{ id: number; tax_rate: number }>(
        "SELECT id, tax_rate FROM products WHERE shop_id = ? AND id IN (SELECT value FROM json_each(?))",
        [shop, idList(productIds)],
        tx,
      )
    ).map((row) => [row.id, row.tax_rate]),
  );
  if (rates.size !== productIds.size) throw new Problem("Choose a product for every item.");

  const affected = new Set(productIds);
  if (id !== undefined) {
    const before = await all<{ product_id: number; tax_rate: number }>(
      "SELECT product_id, tax_rate FROM lines WHERE bill_id = ?",
      [id],
      tx,
    );
    for (const line of before) {
      affected.add(line.product_id);
      // An edited bill keeps the tax rate it was made with.
      if (rates.has(line.product_id)) rates.set(line.product_id, line.tax_rate);
    }
  }

  const lines = input.lines.map((line) => {
    const price = input.kind === "damage" ? 0 : line.price;
    const rate = rates.get(line.productId)!;
    return { ...line, price, rate, ...lineAmounts(line.qty, price, rate, input.taxAdded) };
  });
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  const paid = input.paid === "full" ? total : input.paid;
  if (paid > total) throw new Problem("The amount paid is more than the total.");
  const party = await partyId(tx, shop, input.kind, input.party);
  if (paid < total && party === null)
    throw new Problem(
      input.kind === "buy"
        ? "Enter the supplier's name so you know who you owe."
        : "Enter the customer's name so the balance goes to the right person.",
    );

  if (id === undefined) {
    const [row] = await all<{ id: number }>(
      `INSERT INTO bills (shop_id, kind, number, party_id, date, note, tax_added, total, paid, created_by)
       VALUES (:shop, :kind,
         (SELECT COALESCE(MAX(number), 0) + 1 FROM bills WHERE shop_id = :shop AND kind = :kind),
         :party, :date, :note, :added, :total, :paid, :by) RETURNING id`,
      {
        shop,
        kind: input.kind,
        party,
        date: input.date,
        note: input.note,
        added: input.taxAdded ? 1 : 0,
        total,
        paid,
        by: user.account_id,
      },
      tx,
    );
    id = row.id;
  } else {
    await tx.batch([
      {
        sql: "UPDATE bills SET party_id = ?, date = ?, note = ?, tax_added = ?, total = ?, paid = ? WHERE id = ? AND shop_id = ?",
        args: [party, input.date, input.note, input.taxAdded ? 1 : 0, total, paid, id, shop],
      },
      { sql: "DELETE FROM lines WHERE bill_id = ?", args: [id] },
    ]);
  }
  const billId = id;
  await tx.batch(
    lines.map((line) => ({
      sql: `INSERT INTO lines (bill_id, product_id, qty, price, total, tax_rate, tax, expiry)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [billId, line.productId, line.qty, line.price, line.total, line.rate, line.tax,
        input.kind === "buy" ? line.expiry : null],
    })),
  );
  await checkStock(tx, input.kind, affected);
  return billId;
}

export async function removeBill(tx: Transaction, id: number, kind: Kind) {
  const lines = await all<{ product_id: number }>(
    "SELECT product_id FROM lines WHERE bill_id = ?",
    [id],
    tx,
  );
  await tx.batch([
    { sql: "DELETE FROM lines WHERE bill_id = ?", args: [id] },
    { sql: "DELETE FROM bills WHERE id = ?", args: [id] },
  ]);
  await checkStock(tx, kind, new Set(lines.map((line) => line.product_id)));
}

/** Runs after the change but before it is committed, so nothing can slip in between. */
async function checkStock(tx: Transaction, kind: Kind, products: Set<number>) {
  const rows = await all<{ name: string; unit: string; stock: number; sold: number }>(
    `SELECT p.name, p.unit,
       COALESCE(SUM(CASE WHEN b.kind IN ('buy', 'return') THEN l.qty ELSE -l.qty END), 0) AS stock,
       COALESCE(SUM(CASE b.kind WHEN 'sell' THEN l.qty WHEN 'return' THEN -l.qty ELSE 0 END), 0) AS sold
     FROM products p JOIN lines l ON l.product_id = p.id JOIN bills b ON b.id = l.bill_id
     WHERE p.id IN (SELECT value FROM json_each(?)) GROUP BY p.id`,
    [idList(products)],
    tx,
  );
  for (const { name, unit, stock, sold } of rows) {
    if (sold < 0)
      throw new Problem(
        kind === "return"
          ? `You can't return more ${name} than you've sold.`
          : `A return of ${name} depends on this sale. Change the return first.`,
      );
    if (stock < 0)
      throw new Problem(
        kind === "buy" || kind === "return"
          ? `Some of this ${name} has already left your stock. Change those entries first.`
          : `Not enough ${name} in stock: you're ${quantity(-stock)} ${unit} short. Log a buy first if more came in.`,
      );
  }
}
