import Link from "next/link";
import { BillList } from "@/components/bill-list";
import { LogForm } from "@/components/log-form";
import { Stock } from "@/components/stock";
import { requireUser } from "@/lib/auth";
import { displayDate, money, quantity, today } from "@/lib/format";
import { listBills, listExpiring, listParties, listProducts, monthRange, report, soon } from "@/lib/queries";
import { forForm, KINDS, STAFF_KINDS } from "@/lib/types";

export default async function Home() {
  const user = await requireUser();
  const owner = user.role === "owner";
  const kinds = owner ? [...KINDS] : STAFF_KINDS;
  const date = today(user.timezone);
  const { from, to } = monthRange(date);
  const [products, bills, parties, expiring, month] = await Promise.all([
    listProducts(user.shop_id),
    listBills(user.shop_id, { kinds }, 8),
    listParties(user.shop_id),
    listExpiring(user.shop_id, soon(date)),
    owner ? report(user.shop_id, from, to, "month") : null,
  ]);

  if (!products.length)
    return (
      <div className="empty">
        <h1>{owner ? "Add your first product" : "No products yet"}</h1>
        <p>Once a product is here, you can log every time you {owner ? "buy or sell" : "sell"} it.</p>
        {owner && (
          <p className="actions">
            <Link href="/products/new" className="button primary">Add product</Link>
            <Link href="/settings#import" className="button">Import a list</Link>
          </p>
        )}
      </div>
    );

  const low = products.filter((p) => p.stock <= p.low_stock);
  const people = parties
    .filter((party) => owner || party.kind === "customer")
    .map(({ kind, name }) => ({ kind, name }));
  return (
    <div className="split">
      <section>
        <h1>{owner ? "Log a buy or sell" : "Log a sale"}</h1>
        <LogForm products={forForm(products, user)} people={people} currency={user.currency}
          today={date} kinds={kinds} />
      </section>
      <div>
        {month && (
          <section>
            <div className="heading"><h2>This month</h2><Link href="/reports">See reports</Link></div>
            <dl className="figures">
              <div><dt>Sold</dt><dd>{money(month.totals.earned, user.currency)}</dd></div>
              <div><dt>Bought</dt><dd>{money(month.totals.spent, user.currency)}</dd></div>
              <div><dt>Expenses</dt><dd>{money(month.totals.expenses, user.currency)}</dd></div>
              <div><dt>Profit</dt><dd>{money(month.totals.profit, user.currency)}</dd></div>
            </dl>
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
            ? <BillList bills={bills} currency={user.currency} />
            : <p>Nothing logged yet. Entries will show here.</p>}
        </section>
      </div>
    </div>
  );
}
