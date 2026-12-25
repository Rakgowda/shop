import Link from "next/link";
import { BillList } from "@/components/bill-list";
import { LogForm } from "@/components/log-form";
import { Stock } from "@/components/stock";
import { requireUser } from "@/lib/auth";
import { displayDate, money, quantity, today } from "@/lib/format";
import { listBills, listExpiring, listParties, listProducts, monthRange, report, soon } from "@/lib/queries";
import { canManage, forForm, forPeople, kindsFor, payee } from "@/lib/types";

export default async function Home() {
  const user = await requireUser();
  const owner = user.role === "owner";
  const manages = canManage(user);
  const kinds = kindsFor(user);
  const date = today(user.timezone);
  const { from, to } = monthRange(date);
  const [products, bills, parties, expiring, month, day] = await Promise.all([
    listProducts(user.shop_id),
    listBills(user.shop_id, { kinds }, 8),
    listParties(user.shop_id),
    listExpiring(user.shop_id, soon(date)),
    owner ? report(user.shop_id, from, to, "month") : null,
    owner ? report(user.shop_id, date, date, "day") : null,
  ]);

  if (!products.length)
    return (
      <div className="empty">
        <h1>{manages ? "Add your first product" : "No products yet"}</h1>
        <p>Once a product is here, you can log every time you {manages ? "buy or sell" : "sell"} it.</p>
        {manages && (
          <p className="actions">
            <Link href="/products/new" className="button primary">Add product</Link>
            {owner && <Link href="/settings#import" className="button">Import a list</Link>}
          </p>
        )}
      </div>
    );

  const recent = [...new Set(bills.flatMap((bill) => bill.lines.map((line) => line.product_id)))].slice(0, 6);
  const cash = (value: number) => money(value, user.currency);
  const low = products.filter((p) => p.stock <= p.low_stock);
  return (
    <div className="split">
      <section>
        <h1>{manages ? "Log a buy or sell" : "Log a sale"}</h1>
        <LogForm products={forForm(products, user)} people={forPeople(parties, user)} shop={payee(user)} userId={user.account_id}
          today={date} kinds={kinds} recent={recent} />
      </section>
      <div>
        {month && day && (
          <section>
            <div className="heading"><h2>How it&apos;s going</h2><Link href="/reports">See reports</Link></div>
            <table className="summary">
              <thead><tr><th><span className="sr-only">Amount</span></th><th>Today</th><th>This month</th></tr></thead>
              <tbody>
                <tr><th>Sold</th><td>{cash(day.totals.earned)}</td><td>{cash(month.totals.earned)}</td></tr>
                <tr><th>Bought</th><td>{cash(day.totals.spent)}</td><td>{cash(month.totals.spent)}</td></tr>
                <tr><th>Expenses</th><td>{cash(day.totals.expenses)}</td><td>{cash(month.totals.expenses)}</td></tr>
                <tr className="sum"><th>Profit</th><td>{cash(day.totals.profit)}</td><td>{cash(month.totals.profit)}</td></tr>
              </tbody>
            </table>
          </section>
        )}
        {expiring.length > 0 && (
          <section>
            <h2>Expiring soon</h2>
            <ul className="low-list">
              {expiring.map((batch, index) => (
                <li key={index}>
                  <Link href={`/products/${batch.product_id}`}>{batch.name}</Link>
                  <span className="stock low">
                    {quantity(batch.qty)} {batch.unit} {batch.expiry < date ? "expired" : "by"} {displayDate(batch.expiry)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {low.length > 0 && (
          <section>
            <h2>Restock soon</h2>
            <ul className="low-list">
              {low.map((p) => (
                <li key={p.id}><Link href={`/products/${p.id}`}>{p.name}</Link><Stock product={p} /></li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <div className="heading"><h2>Latest entries</h2><Link href="/log">See full log</Link></div>
          {bills.length
            ? <BillList bills={bills} currency={user.currency} today={date} />
            : <p>Nothing logged yet. Entries will show here.</p>}
        </section>
      </div>
    </div>
  );
}
