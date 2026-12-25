import { SearchForm } from "@/components/search-form";
import Link from "@/components/link";
import { BillList } from "@/components/bill-list";
import { Filters } from "@/components/more";
import { isPeriod, Periods } from "@/components/periods";
import { requireUser } from "@/lib/auth";
import { isDate, today } from "@/lib/format";
import { listBills, listProducts } from "@/lib/queries";
import { isKind, KIND_LABEL, kindsFor } from "@/lib/types";

export const metadata = { title: "Log" };

const PAGE_SIZE = 50;
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Log({ searchParams }: Props) {
  const user = await requireUser();
  const allowed = kindsFor(user);
  const query = await searchParams;
  const date = today(user.timezone);
  const get = (name: string) => (typeof query[name] === "string" ? query[name] : "");
  const digits = (name: string) => (/^\d{1,9}$/.test(get(name)) ? Number(get(name)) : undefined);

  const filter = {
    product: digits("product"),
    from: isDate(get("from")) ? get("from") : undefined,
    to: isDate(get("to")) ? get("to") : undefined,
  };
  const wanted = get("kind");
  const kind = isKind(wanted) && allowed.includes(wanted) ? wanted : undefined;
  const page = Math.max(1, digits("page") ?? 1);
  const [products, rows] = await Promise.all([
    listProducts(user.shop_id),
    // One extra row tells us whether there is another page.
    listBills(user.shop_id, { ...filter, kinds: kind ? [kind] : allowed }, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE),
  ]);
  const bills = rows.slice(0, PAGE_SIZE);
  const link = (changes: Record<string, string>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filter, kind, ...changes })) if (value) params.set(key, String(value));
    return `/log?${params}`;
  };
  const filtered = Object.values({ ...filter, kind }).some(Boolean);

  return (
    <>
      <h1>Log</h1>
      <Periods today={date} from={filter.from} to={filter.to} href={(from, to) => link({ from, to })} />
      <Filters key={JSON.stringify({ ...filter, kind })} open={Boolean(filter.product || kind || ((filter.from || filter.to) && !isPeriod(date, filter.from, filter.to)))}>
        <SearchForm action="/log" className="filters">
          <label>
            Product
            <select name="product" defaultValue={filter.product ?? ""}>
              <option value="">All products</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label>
            Type
            <select name="kind" defaultValue={kind ?? ""}>
              <option value="">Everything</option>
              {allowed.map((option) => <option key={option} value={option}>{KIND_LABEL[option]}</option>)}
            </select>
          </label>
          <label>From<input type="date" name="from" defaultValue={filter.from} /></label>
          <label>To<input type="date" name="to" defaultValue={filter.to} /></label>
          <button>Filter</button>
        </SearchForm>
      </Filters>
      {filtered && <p><Link href="/log">Clear filters</Link></p>}
      {bills.length ? (
        <BillList bills={bills} currency={user.currency} today={date} />
      ) : (
        <p>{filtered || page > 1 ? "No entries match these filters." : "Nothing logged yet. Log your first entry from Home."}</p>
      )}
      <nav className="pager" aria-label="Log pages">
        {page > 1 && <Link className="button" href={link({ page: String(page - 1) })}>Newer</Link>}
        {rows.length > PAGE_SIZE && <Link className="button" href={link({ page: String(page + 1) })}>Older</Link>}
      </nav>
    </>
  );
}
