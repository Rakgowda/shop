import Form from "next/form";
import Link from "next/link";
import { EntryTable } from "@/components/entry-table";
import { requireUser } from "@/lib/auth";
import { isDate } from "@/lib/format";
import { listEntries, listProducts } from "@/lib/queries";

export const metadata = { title: "Log" };

const PAGE_SIZE = 50;
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Log({ searchParams }: Props) {
  const user = await requireUser();
  const query = await searchParams;
  const get = (name: string) => (typeof query[name] === "string" ? query[name] : "");
  const digits = (name: string) => (/^\d{1,9}$/.test(get(name)) ? Number(get(name)) : undefined);

  const filter = {
    product: digits("product"),
    kind: ["buy", "sell"].includes(get("kind")) ? get("kind") : undefined,
    from: isDate(get("from")) ? get("from") : undefined,
    to: isDate(get("to")) ? get("to") : undefined,
  };
  const page = Math.max(1, digits("page") ?? 1);
  const [products, rows] = await Promise.all([
    listProducts(user.id),
    // One extra row tells us whether there is another page.
    listEntries(user.id, filter, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE),
  ]);
  const entries = rows.slice(0, PAGE_SIZE);
  const pageLink = (number: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) if (value) params.set(key, String(value));
    params.set("page", String(number));
    return `/log?${params}`;
  };
  const filtered = Object.values(filter).some(Boolean);

  return (
    <>
      <h1>Log</h1>
      <Form key={JSON.stringify(filter)} action="/log" className="filters">
        <label>
          Product
          <select name="product" defaultValue={filter.product ?? ""}>
            <option value="">All products</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>
          Type
          <select name="kind" defaultValue={filter.kind ?? ""}>
            <option value="">Buys and sells</option>
            <option value="buy">Buys</option>
            <option value="sell">Sells</option>
          </select>
        </label>
        <label>From<input type="date" name="from" defaultValue={filter.from} /></label>
        <label>To<input type="date" name="to" defaultValue={filter.to} /></label>
        <button>Filter</button>
        {filtered && <Link href="/log">Clear filters</Link>}
      </Form>
      {entries.length ? (
        <EntryTable entries={entries} currency={user.currency} />
      ) : (
        <p>{filtered || page > 1 ? "No entries match these filters." : "Nothing logged yet. Log a buy or sell from Home."}</p>
      )}
      <nav className="pager" aria-label="Log pages">
        {page > 1 && <Link href={pageLink(page - 1)}>Newer</Link>}
        {rows.length > PAGE_SIZE && <Link href={pageLink(page + 1)}>Older</Link>}
      </nav>
    </>
  );
}
