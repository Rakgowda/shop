import Link from "@/components/link";
import { notFound } from "next/navigation";
import { BillList } from "@/components/bill-list";
import { DeleteButton } from "@/components/delete-button";
import { LogForm } from "@/components/log-form";
import { ProductForm } from "@/components/product-form";
import { Stock } from "@/components/stock";
import { removeProduct, restoreProduct } from "@/lib/actions/products";
import { requireUser } from "@/lib/auth";
import { money, percent, quantity, taxName, today } from "@/lib/format";
import { getProduct, listBills, listParties, listProducts } from "@/lib/queries";
import { canManage, forForm, forPeople, kindsFor, payee } from "@/lib/types";

export const metadata = { title: "Product" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const manages = canManage(user);
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const product = await getProduct(user.shop_id, Number(id));
  if (!product || (product.archived && !owner)) notFound();
  const [bills, products, parties] = await Promise.all([
    listBills(user.shop_id, { product: product.id, kinds: kindsFor(user) }, 6),
    listProducts(user.shop_id),
    listParties(user.shop_id),
  ]);
  const cash = (value: number) => money(value, user.currency);
  const { sold, spent, earned, profit, ...details } = product;

  return (
    <>
      <div className="heading">
        <div className="product-head">
          {product.photo > 0 && <img src={`/photos/${product.id}?v=${product.photo}`} alt={product.name} />}
          <div>
            <h1>{product.name}</h1>
            <p className="product-meta">{[product.category, product.sku, product.barcode, product.hsn && `HSN ${product.hsn}`].filter(Boolean).join(", ")}</p>
            <Stock product={product} />
            {product.notes && <p className="notes">{product.notes}</p>}
          </div>
        </div>
        <div>
          <span className="tag"><strong>{cash(product.sell_price)}</strong> / {product.unit}</span>
          {product.tax_rate > 0 && <p className="product-meta">{percent(product.tax_rate)} {taxName(user.currency)}</p>}
        </div>
      </div>
      <div className="split">
        <section>
          {product.archived ? (
            <form action={restoreProduct} className="stack">
              <input type="hidden" name="id" value={product.id} />
              <p>You removed this product. Its past entries are still in the log.</p>
              <button className="primary">Restore product</button>
            </form>
          ) : (
            <>
              <h2>{manages ? "Log a buy or sell" : "Log a sale"}</h2>
              {/* Remount when saved prices change so the form picks up the new ones.
                  Keys are sent to the browser, so staff must not get the buy price in one. */}
              <LogForm key={manages ? `${product.buy_price}-${product.sell_price}` : product.sell_price} products={forForm(products, user)}
                people={forPeople(parties, user)} shop={payee(user)} userId={user.account_id} today={today(user.timezone)} kinds={kindsFor(user)}
                preset={product.id} />
            </>
          )}
        </section>
        <div>
          {owner && (
            <section>
              <h2>All time</h2>
              <dl className="figures">
                <div><dt>Sold ({quantity(sold)} {product.unit})</dt><dd>{cash(earned)}</dd></div>
                <div><dt>Bought</dt><dd>{cash(spent)}</dd></div>
                <div><dt>Profit</dt><dd>{cash(profit)}</dd></div>
              </dl>
            </section>
          )}
          <section>
            <div className="heading">
              <h2>Latest entries</h2>
              <Link href={`/log?product=${product.id}`}>See all</Link>
            </div>
            {bills.length
              ? <BillList bills={bills} currency={user.currency} today={today(user.timezone)} />
              : <p>Nothing logged for this product yet.</p>}
          </section>
          {manages && !product.archived && (
            <section>
              <details>
                <summary>Edit product details</summary>
                <ProductForm product={details} />
                {owner && (
                  <DeleteButton id={product.id} action={removeProduct} label={`Remove ${product.name}`}
                    confirmText={`Remove ${product.name} from your products? Entries already logged stay in the log.`}>
                    Remove product
                  </DeleteButton>
                )}
              </details>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
