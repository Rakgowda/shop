import { SearchForm } from "@/components/search-form";
import Link from "@/components/link";
import { Chips } from "@/components/chips";
import { Filters, Panel } from "@/components/more";
import { SalesChart } from "@/components/sales-chart";
import { requireOwner } from "@/lib/auth";
import { addDays, bucketsBetween, displayDate, GROUPS, isDate, money, monthStart, quantity, today, type Group } from "@/lib/format";
import { isGst } from "@/lib/india";
import { byUnit } from "@/lib/items";
import { listProducts, report } from "@/lib/queries";

export const metadata = { title: "Reports" };

const MAX_BARS = 100;
const NAMES: Record<Group, string> = { day: "Day", week: "Week", month: "Month" };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Reports({ searchParams }: Props) {
  const user = await requireOwner();
  const query = await searchParams;
  const date = today(user.timezone);
  const valid = (value: unknown): value is string =>
    typeof value === "string" && isDate(value) && value >= "2000-01-01" && value <= date;
  let from = valid(query.from) ? query.from : monthStart(date);
  let to = valid(query.to) ? query.to : date;
  if (from > to) [from, to] = [to, from];
  let group: Group = GROUPS.find((option) => option === query.group) ?? "day";
  // Too many bars can't be read, so long periods step up to weeks or months.
  while (group !== "month" && bucketsBetween(from, to, group).length > MAX_BARS)
    group = GROUPS[GROUPS.indexOf(group) + 1];

  const [{ totals, series, products }, stocked] = await Promise.all([
    report(user.shop_id, from, to, group),
    listProducts(user.shop_id),
  ]);
  const cash = (value: number) => money(value, user.currency);
  const label = (bucket: string) =>
    group === "month"
      ? displayDate(bucket).replace(/^\d+ /, "")
      : group === "week" ? `Week of ${displayDate(bucket)}` : displayDate(bucket);
  const byProduct = products.sort((a, b) => b.earned - a.earned || b.spent - a.spent || a.name.localeCompare(b.name));
  const damaged = products.some((p) => p.damaged);
  const amount = (qty: number, unit: string) => (qty ? `${quantity(qty)} ${unit}` : "–");
  const units = (key: "bought" | "sold" | "damaged") =>
    byUnit(products, key).map(({ unit, qty }) => <div key={unit}>{quantity(qty)} {unit}</div>);
  const sold = new Set(products.filter((p) => p.sold > 0).map((p) => p.id));
  const still = stocked.filter((p) => p.stock > 0 && !sold.has(p.id));
  const active = series.filter((row) => row.earned || row.spent || row.expenses || row.profit);
  const lastMonth = monthStart(date, -1);
  const presets = [
    ["This month", monthStart(date), date, "day"],
    ["Last month", lastMonth, addDays(monthStart(date), -1), "day"],
    ["Last 3 months", monthStart(date, -2), date, "week"],
    ["This year", `${date.slice(0, 4)}-01-01`, date, "month"],
  ];

  return (
    <>
      <div className="heading">
        <h1>Reports</h1>
        {isGst(user.currency) && <Link href="/reports/gst">Monthly GST summary</Link>}
      </div>
      <Chips>
        {presets.map(([name, start, end, by]) => (
          <Link key={name} href={`/reports?from=${start}&to=${end}&group=${by}`}
            aria-current={start === from && end === to ? "true" : undefined}>{name}</Link>
        ))}
      </Chips>
      <Filters key={`${from}${to}${group}`} open={!presets.some(([, start, end, by]) => start === from && end === to && by === group)}>
        <SearchForm action="/reports" className="filters">
          <label>From<input type="date" name="from" max={date} defaultValue={from} /></label>
          <label>To<input type="date" name="to" max={date} defaultValue={to} /></label>
          <label>
            Group by
            <select name="group" defaultValue={group}>
              {GROUPS.map((option) => <option key={option} value={option}>{NAMES[option]}</option>)}
            </select>
          </label>
          <button>Show</button>
        </SearchForm>
      </Filters>

      <section>
        <dl className="figures">
          <div><dt>Sold</dt><dd>{cash(totals.earned)}</dd></div>
          <div><dt>Bought</dt><dd>{cash(totals.spent)}</dd></div>
          <div><dt>Expenses</dt><dd>{cash(totals.expenses)}</dd></div>
          {totals.damage > 0 && <div><dt>Damaged stock</dt><dd>{cash(totals.damage)}</dd></div>}
          <div><dt>Profit</dt><dd>{cash(totals.profit)}</dd></div>
          {(totals.taxCharged !== 0 || totals.taxPaid !== 0) && (
            <>
              <div><dt>Tax in sales</dt><dd>{cash(totals.taxCharged)}</dd></div>
              <div><dt>Tax in purchases</dt><dd>{cash(totals.taxPaid)}</dd></div>
            </>
          )}
        </dl>
        <small>Profit is sales without tax, minus the average cost of what was sold, damaged stock and expenses.</small>
      </section>

      <section>
        <h2>Sales by {NAMES[group].toLowerCase()}</h2>
        {active.length ? (
          <SalesChart currency={user.currency}
            bars={series.map((row) => ({ label: label(row.bucket), value: row.earned }))} />
        ) : <p>Nothing was logged in this period.</p>}
      </section>

      {byProduct.length > 0 && (
        <section>
          <h2>By product</h2>
          <div className="table-wrap items">
            <table>
              <thead>
                <tr>
                  <th>Product</th><th>Bought</th><th>Bought for</th><th>Sold</th><th>Sold for</th>
                  {damaged && <th>Damaged</th>}<th>Profit</th>
                </tr>
              </thead>
              <tbody>
                {byProduct.map((p) => (
                  <tr key={p.id}>
                    <th><Link href={`/products/${p.id}`}>{p.name}</Link></th>
                    <td data-label="Bought">{amount(p.bought, p.unit)}</td><td>{p.spent ? cash(p.spent) : "–"}</td>
                    <td data-label="Sold">{amount(p.sold, p.unit)}</td><td>{p.earned ? cash(p.earned) : "–"}</td>
                    {damaged && <td data-label="Damaged" className={p.damaged ? undefined : "none"}>{amount(p.damaged, p.unit)}</td>}
                    <td data-label="Profit" className="corner">{cash(p.profit)}</td>
                  </tr>
                ))}
                <tr className="sum">
                  <th>Total</th>
                  <td data-label="Bought">{units("bought")}</td><td>{cash(totals.spent)}</td>
                  <td data-label="Sold">{units("sold")}</td><td>{cash(totals.earned)}</td>
                  {damaged && <td data-label="Damaged">{units("damaged")}</td>}
                  <td data-label="Profit" className="corner">{cash(totals.profit + totals.expenses)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p><small>Best sellers come first. Profit here is after damaged stock but before expenses.</small></p>
          <p><Link href={`/items?from=${from}&to=${to}`}>See bags and stock for each item</Link></p>
        </section>
      )}

      {active.length > 0 && (
        <Panel title={`By ${NAMES[group].toLowerCase()}`} about="Sold, bought, expenses and profit">
          <div className="table-wrap">
            <table>
              <thead><tr><th>{NAMES[group]}</th><th>Sold</th><th>Bought</th><th>Expenses</th><th>Profit</th></tr></thead>
              <tbody>
                {active.map((row) => (
                  <tr key={row.bucket}>
                    <th>{label(row.bucket)}</th>
                    <td>{cash(row.earned)}</td><td>{cash(row.spent)}</td>
                    <td>{cash(row.expenses)}</td><td>{cash(row.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {still.length > 0 && (
        <Panel title="In stock but not selling" about={`${still.length} ${still.length === 1 ? "product" : "products"}`}>
          <ul className="low-list">
            {still.map((p) => (
              <li key={p.id}><Link href={`/products/${p.id}`}>{p.name}</Link><span>{quantity(p.stock)} {p.unit}</span></li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
