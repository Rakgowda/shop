import Form from "next/form";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { countBags } from "@/lib/bags";
import { addDays, bucketOf, displayDate, money, monthStart, quantity, taxName, today } from "@/lib/format";
import { listItems, readItemFilter, type Item } from "@/lib/items";
import { listProducts } from "@/lib/queries";

export const metadata = { title: "Items" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Adds up each unit separately: kilos and pieces don't mix. */
function byUnit(items: Item[], key: "bought" | "sold" | "damaged") {
  const units = new Map<string, { unit: string; qty: number }>();
  for (const item of items) {
    const name = item.unit.toLowerCase();
    const sum = units.get(name) ?? { unit: item.unit, qty: 0 };
    sum.qty += item[key];
    units.set(name, sum);
  }
  return [...units.values()].filter(({ qty }) => qty);
}

export default async function Items({ searchParams }: Props) {
  const user = await requireOwner();
  const query = await searchParams;
  const date = today(user.timezone);
  const filter = readItemFilter((name) => query[name], date);
  const { from, to, product, category } = filter;
  const [items, current, removed] = await Promise.all([
    listItems(user.shop_id, filter),
    listProducts(user.shop_id),
    listProducts(user.shop_id, "", true),
  ]);
  const categories = [
    ...new Map(
      [...removed, ...current].filter((p) => p.category).map((p) => [p.category.toLowerCase(), p.category]),
    ).values(),
  ].sort((a, b) => a.localeCompare(b));

  const cash = (value: number) => money(value, user.currency);
  const sum = (key: "spent" | "earned" | "bags_bought" | "bags_sold") => items.reduce((total, item) => total + item[key], 0);
  const damage = items.some((item) => item.damaged);
  const address = (start: string, end: string) => {
    const params = new URLSearchParams({ from: start, to: end });
    if (product) params.set("product", String(product));
    if (category) params.set("category", category);
    return params;
  };
  const yesterday = addDays(date, -1);
  const presets = [
    ["Today", date, date],
    ["Yesterday", yesterday, yesterday],
    ["This week", bucketOf(date, "week"), date],
    ["This month", monthStart(date), date],
    ["Last month", monthStart(date, -1), addDays(monthStart(date), -1)],
  ];
  const amount = (qty: number, unit: string, bags: number) =>
    qty || bags ? <>{quantity(qty)} {unit}{bags !== 0 && <small>{countBags(bags)}</small>}</> : "–";
  const totals = (key: "bought" | "sold" | "damaged", bags = 0) => (
    <>
      {byUnit(items, key).map(({ unit, qty }) => <div key={unit}>{quantity(qty)} {unit}</div>)}
      {bags !== 0 && <small>{countBags(bags)}</small>}
    </>
  );

  return (
    <>
      <h1>Items bought and sold</h1>
      <p className="actions">
        {presets.map(([name, start, end]) => (
          <Link key={name} href={`/items?${address(start, end)}`}
            aria-current={start === from && end === to ? "true" : undefined}>{name}</Link>
        ))}
      </p>
      <Form key={String(address(from, to))} action="/items" className="filters">
        <label>From<input type="date" name="from" max={date} defaultValue={from} /></label>
        <label>To<input type="date" name="to" max={date} defaultValue={to} /></label>
        <label>
          Product
          <select name="product" defaultValue={product ?? ""}>
            <option value="">All products</option>
            {current.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            {removed.map((p) => <option key={p.id} value={p.id}>{p.name} (removed)</option>)}
          </select>
        </label>
        {categories.length > 0 && (
          <label>
            Category
            <select name="category" defaultValue={categories.find((c) => c.toLowerCase() === category.toLowerCase()) ?? ""}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        )}
        <button>Show</button>
        {(product || category) && <Link href={`/items?from=${from}&to=${to}`}>All items</Link>}
      </Form>

      <section>
        <h2>{from === to ? displayDate(from) : `${displayDate(from)} to ${displayDate(to)}`}</h2>
        {items.length ? (
          <>
            <div className="table-wrap items">
              <table>
                <thead>
                  <tr>
                    <th>Item</th><th>Bought</th><th>Bought for</th><th>Sold</th><th>Sold for</th>
                    {damage && <th>Damaged</th>}<th>In stock now</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <th><Link href={`/log?product=${item.id}&from=${from}&to=${to}`}>{item.name}</Link></th>
                      <td>{amount(item.bought, item.unit, item.bags_bought)}</td>
                      <td>{item.spent ? cash(item.spent) : "–"}</td>
                      <td>{amount(item.sold, item.unit, item.bags_sold)}</td>
                      <td>{item.earned ? cash(item.earned) : "–"}</td>
                      {damage && <td>{amount(item.damaged, item.unit, 0)}</td>}
                      <td>{quantity(item.stock)} {item.unit}</td>
                    </tr>
                  ))}
                  <tr className="sum">
                    <th>Total</th>
                    <td>{totals("bought", sum("bags_bought"))}</td><td>{cash(sum("spent"))}</td>
                    <td>{totals("sold", sum("bags_sold"))}</td><td>{cash(sum("earned"))}</td>
                    {damage && <td>{totals("damaged")}</td>}<td />
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              <small>
                Amounts are after discounts and include {taxName(user.currency)}. Customer returns are taken off what was
                sold. Opening stock counts as bought. Bags are counted when you weigh them one by one.
              </small>
            </p>
            <p className="actions">
              <a href={`/export/items?${address(from, to)}`} className="button" download>Download</a>
            </p>
          </>
        ) : <p>Nothing was bought or sold{product || category ? " that matches these filters" : ""} in this period.</p>}
      </section>
    </>
  );
}
