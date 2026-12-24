"use client";

import { createProduct, updateProduct } from "@/lib/actions";
import { moneyInput, qtyInput } from "@/lib/format";
import type { Product } from "@/lib/queries";
import { Feedback } from "./feedback";
import { useSubmit } from "./use-submit";

export function ProductForm({ product }: { product?: Product }) {
  const { result, pending, onSubmit } = useSubmit(product ? updateProduct : createProduct);
  return (
    <form onSubmit={onSubmit} className="stack">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="fields">
        <label className="wide">
          Name
          <input name="name" maxLength={120} required defaultValue={product?.name} />
        </label>
        <label>
          Buy price
          <input name="buy_price" inputMode="decimal" required
            defaultValue={product && moneyInput(product.buy_price)} />
        </label>
        <label>
          Sell price
          <input name="sell_price" inputMode="decimal" required
            defaultValue={product && moneyInput(product.sell_price)} />
        </label>
        <label>
          Unit
          <input name="unit" maxLength={20} required defaultValue={product?.unit ?? "pcs"} />
          <small>pcs, kg, box, litre</small>
        </label>
        <label>
          Low stock level
          <input name="low_stock" inputMode="decimal"
            defaultValue={product ? qtyInput(product.low_stock) : ""} />
          <small>Warns you at or below this</small>
        </label>
        <label>
          Category (optional)
          <input name="category" maxLength={60} defaultValue={product?.category} />
        </label>
        <label>
          Product code (optional)
          <input name="sku" maxLength={60} defaultValue={product?.sku} />
        </label>
        {!product && (
          <label className="wide">
            Stock you have now (optional)
            <input name="opening" inputMode="decimal" />
            <small>Logged as a purchase today at the buy price</small>
          </label>
        )}
        <label className="wide">
          Notes (optional)
          <textarea name="notes" rows={3} maxLength={2000} defaultValue={product?.notes} />
        </label>
      </div>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>{product ? "Save changes" : "Add product"}</button>
    </form>
  );
}
