import { SearchForm } from "@/components/search-form";
import Link from "@/components/link";
import { Stock } from "@/components/stock";
import { requireUser } from "@/lib/auth";
import { money } from "@/lib/format";
import { listProducts } from "@/lib/queries";
import { canManage } from "@/lib/types";

export const metadata = { title: "Products" };

type Props = { searchParams: Promise<{ q?: string | string[]; removed?: string }> };

export default async function Products({ searchParams }: Props) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const { q, removed } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const showRemoved = owner && removed === "1";
  const products = await listProducts(user.shop_id, search, showRemoved);
  return (
    <>
      <div className="heading">
        <h1>{showRemoved ? "Removed products" : "Products"}</h1>
        {canManage(user) && !showRemoved && <Link href="/products/new" className="button primary">Add product</Link>}
      </div>
      <SearchForm action="/products" className="filters search">
        {showRemoved && <input type="hidden" name="removed" value="1" />}
        <label>
          Search by name, code or category
          <input type="search" name="q" defaultValue={search} />
        </label>
        <button>Search</button>
      </SearchForm>
      {products.length ? (
        <ul className="shelf">
          {products.map((p) => (
            <li key={p.id}>
              <Link href={`/products/${p.id}`}>
                {p.photo > 0 && <img src={`/photos/${p.id}?v=${p.photo}`} alt="" loading="lazy" />}
                <span className="product-about">
                  <span className="product-name">{p.name}</span>
                  <span className="product-meta">{[p.category, p.sku].filter(Boolean).join(", ")}</span>
                  <Stock product={p} />
                </span>
                <span className="tag"><strong>{money(p.sell_price, user.currency)}</strong> / {p.unit}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {search
            ? <>No products match “{search}”. <Link href="/products">Show all products</Link></>
            : showRemoved ? "You haven't removed any products." : "No products yet."}
        </p>
      )}
      {owner && (
        <p className="after-list">
          {showRemoved
            ? <Link href="/products">Back to products</Link>
            : <Link href="/products?removed=1">Removed products</Link>}
        </p>
      )}
    </>
  );
}
