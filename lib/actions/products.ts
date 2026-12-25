"use server";

import type { Transaction } from "@libsql/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireManager, requireOwner } from "../auth";
import { saveBill } from "../bills";
import { parseCsv } from "../csv";
import { all, Problem, run, write } from "../db";
import { flash } from "../flash";
import { attempt, text } from "../forms";
import { moneyInput, parseMoney, parseQty, parseScaled, qtyInput, today } from "../format";
import type { Product, Result, User } from "../types";

type Fields = Pick<
  Product,
  | "name" | "sku" | "barcode" | "hsn" | "category" | "unit"
  | "buy_price" | "sell_price" | "tax_rate" | "low_stock" | "bag_tare" | "notes"
>;

/** Checks typed values, whether they come from the form or a spreadsheet row. */
function readFields(get: (name: keyof Fields) => string): Fields {
  const name = get("name").slice(0, 120);
  const unit = get("unit").slice(0, 20);
  const buy = parseMoney(get("buy_price"));
  const sell = parseMoney(get("sell_price"));
  const low = parseQty(get("low_stock") || "0");
  const tax = parseScaled((get("tax_rate") || "0").replace("%", ""), 2);
  if (!name) throw new Problem("Enter a product name.");
  if (!unit) throw new Problem("Enter the unit you count this product in, such as pcs or kg.");
  if (buy === null) throw new Problem("Enter the buy price as a number, such as 12.50.");
  if (sell === null) throw new Problem("Enter the sell price as a number, such as 12.50.");
  if (low === null) throw new Problem("Enter the low stock level as a number.");
  const bagTare = parseQty(get("bag_tare") || "0");
  if (bagTare === null) throw new Problem("Enter the empty bag's weight as a number, such as 0.5.");
  if (tax === null || tax > 10_000) throw new Problem("Enter the tax rate as a percentage from 0 to 100.");
  const hsn = get("hsn").replace(/\s/g, "");
  if (!/^(\d{4}|\d{6}|\d{8})?$/.test(hsn)) throw new Problem("An HSN or SAC code has 4, 6 or 8 digits.");
  return {
    name,
    unit,
    sku: get("sku").slice(0, 60),
    barcode: get("barcode").slice(0, 60),
    hsn,
    category: get("category").slice(0, 60),
    buy_price: buy,
    sell_price: sell,
    tax_rate: tax,
    low_stock: low,
    bag_tare: bagTare,
    notes: get("notes").slice(0, 2000),
  };
}

async function insertProduct(tx: Transaction, shop: number, fields: Fields): Promise<number> {
  const [row] = await all<{ id: number }>(
    `INSERT INTO products (shop_id, name, sku, barcode, hsn, category, unit, buy_price, sell_price, tax_rate, low_stock, bag_tare, notes)
     VALUES (:shop, :name, :sku, :barcode, :hsn, :category, :unit, :buy_price, :sell_price, :tax_rate, :low_stock, :bag_tare, :notes)
     RETURNING id`,
    { shop, ...fields },
    tx,
  );
  return row.id;
}

async function changeProduct(tx: Transaction, shop: number, id: number, fields: Fields) {
  const { rowsAffected } = await tx.execute({
    sql: `UPDATE products SET name = :name, sku = :sku, barcode = :barcode, hsn = :hsn, category = :category,
            unit = :unit, buy_price = :buy_price, sell_price = :sell_price, tax_rate = :tax_rate,
            low_stock = :low_stock, bag_tare = :bag_tare, notes = :notes WHERE id = :id AND shop_id = :shop`,
    args: { shop, id, ...fields },
  });
  if (!rowsAffected) throw new Problem("This product no longer exists.");
}

function logOpeningStock(
  tx: Transaction,
  user: User,
  lines: { productId: number; qty: number; price: number }[],
) {
  return saveBill(tx, user, {
    kind: "buy",
    date: today(user.timezone),
    note: "Opening stock",
    party: "",
    paid: "full",
    taxAdded: false,
    discount: 0,
    // Paid for before the shop started logging, so it isn't today's cash.
    method: "",
    stateCode: "",
    partyTaxNumber: "",
    lines: lines.map((line) => ({ ...line, discount: 0, expiry: null, bags: "", bagTare: 0 })),
  });
}

/** The browser shrinks photos to a small JPEG before sending them. */
async function readPhoto(form: FormData): Promise<Uint8Array<ArrayBuffer> | null> {
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size) return null;
  if (file.size > 400_000) throw new Problem("That photo is too large.");
  const data = new Uint8Array(await file.arrayBuffer());
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff)
    throw new Problem("That photo couldn't be read. Try a JPEG or PNG.");
  return data;
}

async function savePhoto(tx: Transaction, id: number, data: Uint8Array<ArrayBuffer>) {
  await tx.batch([
    {
      sql: "INSERT INTO photos (product_id, data) VALUES (?, ?) ON CONFLICT (product_id) DO UPDATE SET data = excluded.data",
      args: [id, data],
    },
    { sql: "UPDATE products SET photo = ? WHERE id = ?", args: [Date.now(), id] },
  ]);
}

export async function createProduct(form: FormData): Promise<Result> {
  const user = await requireManager();
  let id = 0;
  const result = await attempt(async () => {
    const fields = readFields((name) => text(form, name, 2000));
    const opening = parseQty(text(form, "opening") || "0");
    if (opening === null) throw new Problem("Enter the stock you have now as a number.");
    const photo = await readPhoto(form);
    id = await write(async (tx) => {
      const productId = await insertProduct(tx, user.shop_id, fields);
      if (photo) await savePhoto(tx, productId, photo);
      if (opening > 0)
        await logOpeningStock(tx, user, [{ productId, qty: opening, price: fields.buy_price }]);
      return productId;
    });
    return {};
  });
  if (result.error) return result;
  revalidatePath("/", "layout");
  await flash("Product added.");
  redirect(`/products/${id}`);
}

export async function updateProduct(form: FormData): Promise<Result> {
  const user = await requireManager();
  return attempt(async () => {
    const id = Number(form.get("id"));
    const fields = readFields((name) => text(form, name, 2000));
    const photo = await readPhoto(form);
    await write(async (tx) => {
      await changeProduct(tx, user.shop_id, id, fields);
      if (photo) await savePhoto(tx, id, photo);
      else if (form.get("remove_photo"))
        await tx.batch([
          { sql: "DELETE FROM photos WHERE product_id = ?", args: [id] },
          { sql: "UPDATE products SET photo = 0 WHERE id = ?", args: [id] },
        ]);
    });
    revalidatePath("/", "layout");
    return { message: "Changes saved." };
  });
}

/** Products with history are hidden instead of deleted, so old bills stay complete. */
export async function removeProduct(id: number): Promise<Result> {
  const user = await requireOwner();
  await write(async (tx) => {
    const args = [Number(id), user.shop_id];
    const { rowsAffected } = await tx.execute({
      sql: "UPDATE products SET archived = 1 WHERE id = ? AND shop_id = ?",
      args,
    });
    const used = await all("SELECT 1 FROM lines WHERE product_id = ? LIMIT 1", [args[0]], tx);
    if (!rowsAffected || used.length) return;
    await tx.batch([
      { sql: "DELETE FROM photos WHERE product_id = ?", args: [args[0]] },
      { sql: "DELETE FROM products WHERE id = ?", args: [args[0]] },
    ]);
  });
  revalidatePath("/", "layout");
  await flash("Product removed.");
  redirect("/products");
}

export async function restoreProduct(form: FormData) {
  const user = await requireOwner();
  await run("UPDATE products SET archived = 0 WHERE id = ? AND shop_id = ?", [
    Number(form.get("id")),
    user.shop_id,
  ]);
  await flash("Product restored.");
  revalidatePath("/", "layout");
}

const COLUMNS: Record<string, keyof Fields | "stock"> = {
  name: "name",
  "product code": "sku",
  barcode: "barcode",
  "hsn code": "hsn",
  category: "category",
  unit: "unit",
  "buy price": "buy_price",
  "sell price": "sell_price",
  "tax %": "tax_rate",
  "low stock level": "low_stock",
  "empty bag weight": "bag_tare",
  notes: "notes",
  stock: "stock",
};

export async function importProducts(form: FormData): Promise<Result> {
  const user = await requireOwner();
  return attempt(async () => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new Problem("Choose a CSV file.");
    const [header, ...rows] = parseCsv(await file.text());
    if (!header) throw new Problem("That file is empty.");
    if (rows.length > 2000) throw new Problem("Import up to 2,000 products at a time.");
    const at = new Map(header.map((title, index) => [COLUMNS[title.toLowerCase()], index]));
    if (!at.has("name")) throw new Problem('The first row needs a "Name" column.');

    const counts = await write(async (tx) => {
      const existing = new Map(
        (
          await all<Product>("SELECT * FROM products WHERE shop_id = ? AND archived = 0", [user.shop_id], tx)
        ).map((product) => [product.name.toLowerCase(), product]),
      );
      const seen = new Set<string>();
      const opening: { productId: number; qty: number; price: number }[] = [];
      let added = 0;
      for (const [index, row] of rows.entries()) {
        const cell = (name: keyof Fields | "stock") =>
          at.has(name) ? (row[at.get(name)!] ?? "") : undefined;
        const key = (cell("name") ?? "").slice(0, 120).toLowerCase();
        const old = existing.get(key);
        // Columns missing from the file keep the values already saved.
        const saved: Partial<Record<keyof Fields, string>> = old
          ? {
              ...old,
              buy_price: moneyInput(old.buy_price),
              sell_price: moneyInput(old.sell_price),
              tax_rate: moneyInput(old.tax_rate),
              low_stock: qtyInput(old.low_stock),
              bag_tare: qtyInput(old.bag_tare),
            }
          : { unit: "pcs" };
        try {
          if (seen.has(key)) throw new Problem("This name is in the file twice.");
          seen.add(key);
          const fields = readFields((name) =>
            name === "unit" ? cell(name) || saved.unit! : (cell(name) ?? saved[name] ?? ""),
          );
          if (old) {
            await changeProduct(tx, user.shop_id, old.id, fields);
            continue;
          }
          const qty = parseQty(cell("stock") || "0");
          if (qty === null) throw new Problem("Enter the stock as a number.");
          const productId = await insertProduct(tx, user.shop_id, fields);
          added++;
          if (qty > 0) opening.push({ productId, qty, price: fields.buy_price });
        } catch (error) {
          if (!(error instanceof Problem)) throw error;
          throw new Problem(`Nothing was imported. Row ${index + 2}: ${error.message}`);
        }
      }
      if (opening.length) await logOpeningStock(tx, user, opening);
      return { added, updated: rows.length - added };
    });
    revalidatePath("/", "layout");
    return { message: `${counts.added} products added, ${counts.updated} updated.` };
  });
}
