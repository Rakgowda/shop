import Link from "next/link";
import { EntryTable } from "@/components/entry-table";
import { LogForm } from "@/components/log-form";
import { Stock } from "@/components/stock";
import { requireUser } from "@/lib/auth";
import { money, today } from "@/lib/format";
import { listEntries, listProducts, totalsSince } from "@/lib/queries";

export default async function Home() {
  const user = await requireUser();
  const date = today(user.timezone);
  const [products, entries, month] = await Promise.all([
    listProducts(user.id),
    listEntries(user.id, {}, 8),
    totalsSince(user.id, `${date.slice(0, 7)}-01`),
  ]);

  if (!products.length)
    return (
      <div className="empty">
        <h1>Add your first product</h1>
        <p>Once a product is here, you can log every time you buy or sell it.</p>
        <Link href="/products/new" className="button primary">Add product</Link>
      </div>
    );

  const low = products.filter((p) => p.stock <= p.low_stock);
  return (
    <div className="split">
      <section>
        <h1>Log a buy or sell</h1>
        <LogForm products={products} currency={user.currency} today={date} />
      </section>
      <div>
        <section>
          <h2>This month</h2>
          <dl className="figures">
            <div><dt>Sold</dt><dd>{money(month.earned, user.currency)}</dd></div>
            <div><dt>Bought</dt><dd>{money(month.spent, user.currency)}</dd></div>
            <div><dt>Profit on sales</dt><dd>{money(month.profit, user.currency)}</dd></div>
          </dl>
        </section>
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
          {entries.length ? (
            <EntryTable entries={entries} currency={user.currency} />
          ) : (
            <p>Nothing logged yet. Your buys and sells will show here.</p>
          )}
        </section>
      </div>
    </div>
  );
}
