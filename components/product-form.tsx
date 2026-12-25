"use client";

import { useState } from "react";
import { createProduct, updateProduct } from "@/lib/actions/products";
import { moneyInput, qtyInput } from "@/lib/format";
import type { ProductDetails, Result } from "@/lib/types";
import { Feedback } from "./feedback";
import { ScanButton } from "./scan";
import { useSubmit } from "./use-submit";

/** Shrinks a photo to a small JPEG, which also strips details such as location. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 640 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/jpeg", 0.8),
  );
}

const withPhoto = (action: (form: FormData) => Promise<Result>) => async (form: FormData) => {
  const file = form.get("photo");
  if (file instanceof File && file.size) {
    try {
      form.set("photo", await shrink(file), "photo.jpg");
    } catch {
      return { error: "That photo couldn't be read. Try a JPEG or PNG." };
    }
  }
  return action(form);
};

export function ProductForm({ product }: { product?: ProductDetails }) {
  const { result, pending, onSubmit } = useSubmit(
    withPhoto(product ? updateProduct : createProduct),
    (form) => {
      const photo = form.elements.namedItem("photo");
      if (photo instanceof HTMLInputElement) photo.value = "";
    },
  );
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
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
          <small>How you count it: pcs, kg, box</small>
        </label>
        {!product && (
          <label>
            Stock now (optional)
            <input name="opening" inputMode="decimal" />
            <small>Logged as a purchase today at the buy price</small>
          </label>
        )}
      </div>
      <details open={Boolean(product)}>
        <summary>{product ? "Other details" : "More details (optional)"}</summary>
        <div className="fields">
          <label>
            Low stock level
            <input name="low_stock" inputMode="decimal"
              defaultValue={product ? qtyInput(product.low_stock) : ""} />
            <small>Warns you at or below this</small>
          </label>
          <label>
            Category
            <input name="category" maxLength={60} defaultValue={product?.category} />
          </label>
          <label>
            Product code
            <input name="sku" maxLength={60} defaultValue={product?.sku} />
          </label>
          <label>
            Tax or GST %
            <input name="tax_rate" inputMode="decimal"
              defaultValue={product?.tax_rate ? String(product.tax_rate / 100) : ""} />
            <small>When you log a sale, choose if your prices include it</small>
          </label>
          <label>
            Empty bag weight
            <input name="bag_tare" inputMode="decimal"
              defaultValue={product?.bag_tare ? qtyInput(product.bag_tare) : ""} />
            <small>Such as 0.5. Taken off each bag you weigh</small>
          </label>
          <label className="wide">
            HSN or SAC code
            <input name="hsn" inputMode="numeric" maxLength={12} defaultValue={product?.hsn} />
            <small>4, 6 or 8 digits, printed on GST bills</small>
          </label>
          <div className="code-row wide">
            <label>
              Barcode
              <input name="barcode" maxLength={60} value={barcode}
                onChange={(event) => setBarcode(event.target.value)} />
            </label>
            <ScanButton onScan={setBarcode} />
          </div>
          <label className="wide">
            Photo
            <input name="photo" type="file" accept="image/*" />
          </label>
          {product && product.photo > 0 && (
            <label className="check wide">
              <input name="remove_photo" type="checkbox" key={product.photo} /> Remove the current photo
            </label>
          )}
          <label className="wide">
            Notes
            <textarea name="notes" rows={3} maxLength={2000} defaultValue={product?.notes} />
          </label>
        </div>
      </details>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>{product ? "Save changes" : "Add product"}</button>
    </form>
  );
}
