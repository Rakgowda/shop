import "server-only";
import type { Transaction } from "@libsql/client";
import { billAmounts } from "./amounts";
import { all, Problem } from "./db";
import { quantity } from "./format";
import { isGst } from "./india";
import type { Kind, Method, User } from "./types";

export type LineInput = {
  productId: number;
  qty: number;
  price: number;
  discount: number;
  expiry: string | null;
  bags: string;
  bagTare: number;
};

export type BillInput = {
  kind: Kind;
  date: string;
  note: string;
  party: string;
  /** "full" follows the total, whatever it comes to. */
  paid: number | "full";
  /** Prices were typed without tax, so it goes on top. */
  taxAdded: boolean;
  discount: number;
  method: Method | "";
  stateCode: string;
  partyTaxNumber: string;
  lines: LineInput[];
};

const idList = (ids: Iterable<number>) => JSON.stringify([...ids]);

async function partyId(tx: Transaction, shop: number, kind: Kind, name: string, taxNumber: string) {
  if (!name || kind === "damage") return null;
  const [row] = await all<{ id: number }>(
    `INSERT INTO parties (shop_id, kind, name, tax_number) VALUES (?, ?, ?, ?)
     ON CONFLICT (shop_id, kind, name) DO UPDATE
       SET tax_number = COALESCE(NULLIF(excluded.tax_number, ''), parties.tax_number) RETURNING id`,
    [shop, kind === "buy" ? "supplier" : "customer", name, taxNumber],
    tx,
  );
  return row.id;
}

/** Creates a bill, or replaces the contents of bill `id`. */
export async function saveBill(tx: Transaction, user: User, input: BillInput, id?: number) {
  const shop = user.shop_id;
  const productIds = new Set(input.lines.map((line) => line.productId));
  type Tax = { id: number; tax_rate: number; hsn: string };
  const taxes = new Map(
    (
      await all<Tax>(
        "SELECT id, tax_rate, hsn FROM products WHERE shop_id = ? AND id IN (SELECT value FROM json_each(?))",
        [shop, idList(productIds)],
        tx,
      )
    ).map((row) => [row.id, row]),
  );
  if (taxes.size !== productIds.size) throw new Problem("Choose a product for every item.");

  const affected = new Set(productIds);
  if (id !== undefined) {
    const before = await all<Tax>(
      "SELECT product_id AS id, tax_rate, hsn FROM lines WHERE bill_id = ? ORDER BY id",
      [id],
      tx,
    );
    for (const line of before) {
      affected.add(line.id);
      // An edited bill keeps the tax rate it was made with, and its HSN code if it had one.
      const now = taxes.get(line.id);
      if (now) taxes.set(line.id, { ...line, hsn: line.hsn || now.hsn });
    }
  }

  const priced = input.lines.map((line) => ({
    ...line,
    rate: taxes.get(line.productId)!.tax_rate,
    hsn: taxes.get(line.productId)!.hsn,
  }));
  const amounts = billAmounts(priced, input.discount, {
    added: input.taxAdded,
    halves: isGst(user.currency) && !input.stateCode,
  });
  const { total } = amounts;
  const lines = priced.map((line, index) => ({ ...line, ...amounts.lines[index] }));
  const paid = input.paid === "full" ? total : input.paid;
  if (paid > total) throw new Problem("The amount paid is more than the total.");
  const party = await partyId(tx, shop, input.kind, input.party, input.partyTaxNumber);
  if (paid < total && party === null)
    throw new Problem(
      input.kind === "buy"
        ? "Enter the supplier's name so you know who you owe."
        : "Enter the customer's name so the balance goes to the right person.",
    );

  const extra = {
    added: input.taxAdded ? 1 : 0,
    discount: input.discount,
    // Nothing changed hands yet when it's all on credit.
    method: paid > 0 ? input.method : "",
    state: input.stateCode,
    taxNumber: input.partyTaxNumber,
  };
  if (id === undefined) {
    const [row] = await all<{ id: number }>(
      `INSERT INTO bills (shop_id, kind, number, party_id, date, note, tax_added, discount,
         method, state_code, party_tax_number, total, paid, created_by)
       VALUES (:shop, :kind,
         (SELECT COALESCE(MAX(number), 0) + 1 FROM bills WHERE shop_id = :shop AND kind = :kind),
         :party, :date, :note, :added, :discount, :method, :state, :taxNumber, :total, :paid, :by) RETURNING id`,
      {
        shop,
        kind: input.kind,
        party,
        date: input.date,
        note: input.note,
        ...extra,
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
        sql: `UPDATE bills SET party_id = :party, date = :date, note = :note, tax_added = :added,
                discount = :discount, method = :method, state_code = :state,
                party_tax_number = :taxNumber, total = :total, paid = :paid
              WHERE id = :id AND shop_id = :shop`,
        args: { party, date: input.date, note: input.note, ...extra, total, paid, id, shop },
      },
      { sql: "DELETE FROM lines WHERE bill_id = ?", args: [id] },
    ]);
  }
  const billId = id;
  await tx.batch(
    lines.map((line) => ({
      sql: `INSERT INTO lines (bill_id, product_id, qty, price, discount, total, tax_rate, tax, hsn, expiry, bags, bag_tare)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [billId, line.productId, line.qty, line.price, line.discount, line.total, line.rate,
        line.tax, line.hsn,
        input.kind === "buy" ? line.expiry : null, line.bags, line.bagTare],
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
