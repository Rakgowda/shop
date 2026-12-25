import Link from "@/components/link";
import { BillList } from "@/components/bill-list";
import { LogForm } from "@/components/log-form";
import { ShortList } from "@/components/more";
import { Stock } from "@/components/stock";
import { requireUser } from "@/lib/auth";
import { displayDate, money, quantity, today } from "@/lib/format";
import { listBills, listExpiring, listParties, listProducts, report, soon } from "@/lib/queries";
import { canManage, forForm, forPeople, kindsFor, payee } from "@/lib/types";

export default async function Home() {
  const user = await requireUser();
  const owner = user.role === "owner";
  const manages = canManage(user);
  const kinds = kindsFor(user);
  const date = today(user.timezone);
  const [products, bills, parties, expiring, day] = await Promise.all([
    listProducts(user.shop_id),
    listBills(user.shop_id, { kinds }, 6),
    listParties(user.shop_id),
    listExpiring(user.shop_id, soon(date)),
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
            {owner && <Link href="/settings?open=import#import" className="button">Import a list</Link>}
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
        {day && (
          <section>
            <div className="heading"><h2>Today</h2><Link href="/reports">See reports</Link></div>
            <dl className="figures">
              <div><dt>Sold</dt><dd>{cash(day.totals.earned)}</dd></div>
              <div><dt>Profit</dt><dd>{cash(day.totals.profit)}</dd></div>
            </dl>
          </section>
        )}
        {expiring.length > 0 && (
          <section>
            <h2>Expiring soon</h2>
            <ShortList>
              {expiring.map((batch, index) => (
                <li key={index}>
                  <Link href={`/products/${batch.product_id}`}>{batch.name}</Link>
                  <span className="stock low">
                    {quantity(batch.qty)} {batch.unit} {batch.expiry < date ? "expired" : "by"} {displayDate(batch.expiry)}
                  </span>
                </li>
              ))}
            </ShortList>
          </section>
        )}
        {low.length > 0 && (
          <section>
            <h2>Restock soon</h2>
            <ShortList>
              {low.map((p) => (
                <li key={p.id}><Link href={`/products/${p.id}`}>{p.name}</Link><Stock product={p} /></li>
              ))}
            </ShortList>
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
