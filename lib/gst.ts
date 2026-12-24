import "server-only";
import { all } from "./db";
import { splitTax, stateName, stateOf } from "./india";
import type { Kind, User } from "./types";

type Amounts = { taxable: number; cgst: number; sgst: number; igst: number };

export type GstBill = Amounts & {
  id: number;
  kind: Kind;
  number: number;
  date: string;
  party: string;
  gstin: string;
  place: string;
  rate: number;
};
export type GstHsn = Amounts & { hsn: string; unit: string; rate: number; qty: number };

export const NO_AMOUNTS: Amounts = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
export function addAmounts<T extends Amounts>(target: T, row: Amounts): T {
  for (const key of ["taxable", "cgst", "sgst", "igst"] as const) target[key] += row[key];
  return target;
}

/** One row for each bill and tax rate, and sales totals for each HSN code. Returns are negative. */
export async function gstMonth(user: User, from: string, to: string) {
  type Row = { state_code: string; taxable: number; tax: number; tax_rate: number };
  const args = { shop: user.shop_id, from, to };
  const amounts = (row: Row): Amounts => {
    const sign = row.taxable < 0 || row.tax < 0 ? -1 : 1;
    const { cgst, sgst, igst } = splitTax(Math.abs(row.tax), Boolean(row.state_code));
    return { taxable: row.taxable, cgst: sign * cgst, sgst: sign * sgst, igst: sign * igst };
  };
  const [bills, hsn] = await Promise.all([
    all<Row & { id: number; kind: Kind; number: number; date: string; party: string; gstin: string }>(
      `SELECT b.id, b.kind, b.number, b.date, b.state_code, b.party_tax_number AS gstin,
         COALESCE(p.name, '') AS party, l.tax_rate,
         SUM(CASE b.kind WHEN 'return' THEN l.tax - l.total ELSE l.total - l.tax END) AS taxable,
         SUM(CASE b.kind WHEN 'return' THEN -l.tax ELSE l.tax END) AS tax
       FROM bills b JOIN lines l ON l.bill_id = b.id LEFT JOIN parties p ON p.id = b.party_id
       WHERE b.shop_id = :shop AND b.kind <> 'damage' AND b.date BETWEEN :from AND :to
       GROUP BY b.id, l.tax_rate ORDER BY b.date, b.id, l.tax_rate`,
      args,
    ),
    all<Row & { kind: Kind; hsn: string; unit: string; qty: number }>(
      `SELECT b.kind, l.hsn, p.unit, l.tax_rate, b.state_code,
         SUM(CASE b.kind WHEN 'return' THEN -l.qty ELSE l.qty END) AS qty,
         SUM(CASE b.kind WHEN 'return' THEN l.tax - l.total ELSE l.total - l.tax END) AS taxable,
         SUM(CASE b.kind WHEN 'return' THEN -l.tax ELSE l.tax END) AS tax
       FROM bills b JOIN lines l ON l.bill_id = b.id JOIN products p ON p.id = l.product_id
       WHERE b.shop_id = :shop AND b.kind IN ('sell', 'return') AND b.date BETWEEN :from AND :to
       GROUP BY b.kind, l.hsn, p.unit, l.tax_rate, b.state_code ORDER BY l.hsn, l.tax_rate`,
      args,
    ),
  ]);

  const byHsn = new Map<string, GstHsn>();
  for (const row of hsn) {
    const key = JSON.stringify([row.hsn, row.unit, row.tax_rate]);
    const entry = byHsn.get(key) ?? { hsn: row.hsn, unit: row.unit, rate: row.tax_rate, qty: 0, ...NO_AMOUNTS };
    entry.qty += row.qty;
    byHsn.set(key, addAmounts(entry, amounts(row)));
  }
  const home = stateName(stateOf(user.tax_number));
  return {
    bills: bills.map((row): GstBill => ({
      id: row.id,
      kind: row.kind,
      number: row.number,
      date: row.date,
      party: row.party,
      gstin: row.gstin,
      place: stateName(row.state_code) || home,
      rate: row.tax_rate,
      ...amounts(row),
    })),
    hsn: [...byHsn.values()],
  };
}
