import { SearchForm } from "@/components/search-form";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { addDays, isDate, money, monthStart, percent, quantity, today } from "@/lib/format";
import { addAmounts, gstMonth, NO_AMOUNTS, type GstBill } from "@/lib/gst";
import { isGst } from "@/lib/india";

export const metadata = { title: "GST summary" };

type Props = { searchParams: Promise<{ month?: string | string[] }> };

export default async function GstPage({ searchParams }: Props) {
  const user = await requireOwner();
  if (!isGst(user.currency)) notFound();
  const query = await searchParams;
  const from = typeof query.month === "string" && isDate(`${query.month}-01`) ? `${query.month}-01` : monthStart(today(user.timezone));
  const month = from.slice(0, 7);
  const { bills, hsn } = await gstMonth(user, from, addDays(monthStart(from, 1), -1));
  const cash = (value: number) => money(value, user.currency);
  const sales = bills.filter((bill) => bill.kind !== "buy");
  // Tax can normally only be claimed back from a registered supplier's invoice.
  const claimable = bills.filter((bill) => bill.kind === "buy" && bill.gstin);
  const otherPurchases = bills.filter((bill) => bill.kind === "buy" && !bill.gstin);
  const tax = (rows: GstBill[]) => rows.reduce((sum, row) => sum + row.cgst + row.sgst + row.igst, 0);
  const missing = hsn.some((row) => !row.hsn && row.rate > 0);

  const byRate = (title: string, rows: GstBill[]) => {
    const rates = new Map<number, typeof NO_AMOUNTS>();
    for (const row of rows) rates.set(row.rate, addAmounts(rates.get(row.rate) ?? { ...NO_AMOUNTS }, row));
    const sum = rows.reduce((total, row) => addAmounts(total, row), { ...NO_AMOUNTS });
    return (
      <section>
        <h2>{title}</h2>
        {rows.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>GST rate</th><th>Taxable value</th><th>CGST</th><th>SGST</th><th>IGST</th></tr></thead>
              <tbody>
                {[...rates].sort((a, b) => a[0] - b[0]).map(([rate, row]) => (
                  <tr key={rate}>
                    <th>{percent(rate)}</th><td>{cash(row.taxable)}</td><td>{cash(row.cgst)}</td>
                    <td>{cash(row.sgst)}</td><td>{cash(row.igst)}</td>
                  </tr>
                ))}
                <tr className="sum">
                  <th>Total</th><td>{cash(sum.taxable)}</td><td>{cash(sum.cgst)}</td>
                  <td>{cash(sum.sgst)}</td><td>{cash(sum.igst)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : <p>None this month.</p>}
      </section>
    );
  };

  return (
    <>
      <p><Link href="/reports">All reports</Link></p>
      <h1>Monthly GST summary</h1>
      <SearchForm key={month} action="/reports/gst" className="filters">
        <label>Month<input type="month" name="month" defaultValue={month} required /></label>
        <button>Show</button>
      </SearchForm>
      <section>
        <dl className="figures">
          <div><dt>GST on sales</dt><dd>{cash(tax(sales))}</dd></div>
          <div><dt>GST on purchases</dt><dd>{cash(tax(claimable))}</dd></div>
          <div><dt>Difference</dt><dd>{cash(tax(sales) - tax(claimable))}</dd></div>
        </dl>
        <p>
          <small>
            For your accountant to check, not a filed return. Returns from customers are already taken off.
            Only purchases with the supplier&apos;s GSTIN are counted.
          </small>
        </p>
        <p className="actions">
          <a href={`/export/gst-bills?month=${month}`} className="button" download>Download bills</a>
          <a href={`/export/gst-hsn?month=${month}`} className="button" download>Download HSN summary</a>
        </p>
      </section>
      {byRate("Sales to customers with a GSTIN", sales.filter((bill) => bill.gstin))}
      {byRate("Sales to everyone else", sales.filter((bill) => !bill.gstin))}
      {byRate("Purchases from suppliers with a GSTIN", claimable)}
      {byRate("Other purchases and opening stock, not counted above", otherPurchases)}
      <section>
        <h2>Sales by HSN code</h2>
        {missing && <p>Some products have no HSN code. Add it to the product, then edit and save the bill to include it.</p>}
        {hsn.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>HSN code</th><th>Quantity</th><th>GST rate</th><th>Taxable value</th><th>CGST</th><th>SGST</th><th>IGST</th></tr></thead>
              <tbody>
                {hsn.map((row) => (
                  <tr key={`${row.hsn} ${row.unit} ${row.rate}`}>
                    <th>{row.hsn || "None"}</th><td>{quantity(row.qty)} {row.unit}</td><td>{percent(row.rate)}</td>
                    <td>{cash(row.taxable)}</td><td>{cash(row.cgst)}</td><td>{cash(row.sgst)}</td><td>{cash(row.igst)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p>None this month.</p>}
      </section>
    </>
  );
}
