import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { EntryTable } from "@/components/entry-table";
import { LogForm } from "@/components/log-form";
import { ProductForm } from "@/components/product-form";
import { Stock } from "@/components/stock";
import { deleteProduct } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { money, quantity, today } from "@/lib/format";
import { getProduct, listEntries } from "@/lib/queries";

export const metadata = { title: "Product" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const product = await getProduct(user.id, Number(id));
  if (!product) notFound();
  const entries = await listEntries(user.id, { product: product.id }, 10);
  const cash = (value: number) => money(value, user.currency);

  return (
    <>
      <div className="heading">
        <div>
          <h1>{product.name}</h1>
          <p className="product-meta">{[product.category, product.sku].filter(Boolean).join(", ")}</p>
          <Stock product={product} />
        </div>
        <span className="tag"><strong>{cash(product.sell_price)}</strong> / {product.unit}</span>
      </div>
      <div className="split">
        <section>
          <h2>Log a buy or sell</h2>
          {/* Remount when saved prices change so the form picks up the new ones. */}
          <LogForm key={`${product.buy_price}-${product.sell_price}`} products={[product]}
            currency={user.currency} today={today(user.timezone)} fixed />
        </section>
        <div>
          <section>
            <h2>All time</h2>
            <dl className="figures">
              <div><dt>Sold ({quantity(product.sold)} {product.unit})</dt><dd>{cash(product.earned)}</dd></div>
              <div><dt>Bought</dt><dd>{cash(product.spent)}</dd></div>
              <div><dt>Profit on sales</dt><dd>{cash(product.profit)}</dd></div>
            </dl>
          </section>
          <section>
            <div className="heading">
              <h2>Latest entries</h2>
              <Link href={`/log?product=${product.id}`}>See all</Link>
            </div>
            {entries.length
              ? <EntryTable entries={entries} currency={user.currency} showProduct={false} />
              : <p>Nothing logged for this product yet.</p>}
          </section>
          <section>
            <details>
              <summary>Edit product details</summary>
              <ProductForm product={product} />
              <DeleteButton id={product.id} action={deleteProduct} label={`Delete ${product.name}`}
                confirmText={`Delete ${product.name} and every buy and sell logged for it? This can't be undone.`}>
                Delete product
              </DeleteButton>
            </details>
          </section>
        </div>
      </div>
    </>
  );
}
