"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  applyPasswordReset,
  checkPassword,
  createResetToken,
  endSession,
  hashPassword,
  requireUser,
  startSession,
} from "./auth";
import { all, db, run } from "./db";
import { CURRENCIES, isDate, parseMoney, parseQty, quantity, today } from "./format";
import { canSendMail, sendResetLink } from "./mail";
import { getProduct } from "./queries";

export type Result = { error?: string; message?: string };

const text = (form: FormData, name: string, max = 200) =>
  String(form.get(name) ?? "").trim().slice(0, max);

const passwordError = (password: string) =>
  password.length < 8 || password.length > 200
    ? "Use a password of 8 to 200 characters."
    : undefined;

const isUniqueError = (error: unknown) => String(error).includes("UNIQUE constraint");

export async function signUp(form: FormData): Promise<Result> {
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const shopName = text(form, "shop_name", 80);
  const currency = text(form, "currency");
  let timezone = text(form, "timezone");

  if (!shopName) return { error: "Enter your shop's name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  const weak = passwordError(password);
  if (weak) return { error: weak };
  if (!Object.hasOwn(CURRENCIES, currency)) return { error: "Choose the currency you trade in." };
  try {
    today(timezone);
  } catch {
    timezone = "UTC";
  }

  let id: number;
  try {
    const result = await run(
      "INSERT INTO users (email, password, shop_name, currency, timezone) VALUES (?, ?, ?, ?, ?)",
      [email, await hashPassword(password), shopName, currency, timezone],
    );
    id = Number(result.lastInsertRowid);
  } catch (error) {
    if (isUniqueError(error))
      return { error: "That email already has an account. Sign in instead." };
    throw error;
  }
  await startSession(id);
  redirect("/");
}

export async function signIn(form: FormData): Promise<Result> {
  const [user] = await all<{ id: number; password: string }>(
    "SELECT id, password FROM users WHERE email = ?",
    [text(form, "email").toLowerCase()],
  );
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!user || !(await checkPassword(password, user.password)))
    return { error: "That email and password don't match an account." };
  await startSession(user.id);
  redirect("/");
}

export async function requestReset(form: FormData): Promise<Result> {
  if (!canSendMail())
    return { error: "This site can't send email yet. Ask whoever runs it to set up email." };
  const email = text(form, "email").toLowerCase();
  // Runs after the reply, so neither the message nor its timing shows who has an account.
  after(async () => {
    try {
      const [user] = await all<{ id: number }>("SELECT id FROM users WHERE email = ?", [email]);
      const token = user && (await createResetToken(user.id));
      if (token) await sendResetLink(email, token);
    } catch (error) {
      console.error("Could not send password reset email:", error);
    }
  });
  return {
    message: "If that email has an account, a reset link is on its way. Check your spam folder too.",
  };
}

export async function resetPassword(form: FormData): Promise<Result> {
  const password = String(form.get("password") ?? "");
  const weak = passwordError(password);
  if (weak) return { error: weak };
  const userId = await applyPasswordReset(text(form, "token"), password);
  if (!userId) return { error: "This link has expired. Request a new one from the sign-in page." };
  await startSession(userId);
  redirect("/");
}

export async function signOut() {
  await endSession();
  redirect("/signin");
}

function readProduct(form: FormData) {
  const name = text(form, "name", 120);
  const unit = text(form, "unit", 20);
  const buy = parseMoney(text(form, "buy_price"));
  const sell = parseMoney(text(form, "sell_price"));
  const low = parseQty(text(form, "low_stock") || "0");
  if (!name) return { error: "Enter a product name." };
  if (!unit) return { error: "Enter the unit you count this product in, such as pcs or kg." };
  if (buy === null) return { error: "Enter the buy price as a number, such as 12.50." };
  if (sell === null) return { error: "Enter the sell price as a number, such as 12.50." };
  if (low === null) return { error: "Enter the low stock level as a number." };
  return {
    values: [
      name,
      text(form, "sku", 60),
      text(form, "category", 60),
      unit,
      buy,
      sell,
      low,
      text(form, "notes", 2000),
    ],
    buy,
  };
}

export async function createProduct(form: FormData): Promise<Result> {
  const user = await requireUser();
  const product = readProduct(form);
  if (product.error !== undefined) return { error: product.error };
  const opening = parseQty(text(form, "opening") || "0");
  if (opening === null) return { error: "Enter the stock you have now as a number." };

  const tx = await (await db()).transaction("write");
  let id: number;
  try {
    const result = await tx.execute({
      sql: `INSERT INTO products (name, sku, category, unit, buy_price, sell_price, low_stock, notes, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [...product.values, user.id],
    });
    id = Number(result.lastInsertRowid);
    if (opening > 0) {
      await tx.execute({
        sql: `INSERT INTO entries (user_id, product_id, kind, qty, price, party, note, date)
              VALUES (?, ?, 'buy', ?, ?, '', 'Opening stock', ?)`,
        args: [user.id, id, opening, product.buy, today(user.timezone)],
      });
    }
    await tx.commit();
  } finally {
    tx.close();
  }
  revalidatePath("/", "layout");
  redirect(`/products/${id}`);
}

export async function updateProduct(form: FormData): Promise<Result> {
  const user = await requireUser();
  const product = readProduct(form);
  if (product.error !== undefined) return { error: product.error };
  const { rowsAffected } = await run(
    `UPDATE products SET name = ?, sku = ?, category = ?, unit = ?, buy_price = ?, sell_price = ?,
       low_stock = ?, notes = ? WHERE id = ? AND user_id = ?`,
    [...product.values, Number(form.get("id")), user.id],
  );
  if (!rowsAffected) return { error: "This product no longer exists." };
  revalidatePath("/", "layout");
  return { message: "Changes saved." };
}

export async function deleteProduct(id: number): Promise<Result> {
  const user = await requireUser();
  const args = [Number(id), user.id];
  await (await db()).batch(
    [
      { sql: "DELETE FROM entries WHERE product_id = ? AND user_id = ?", args },
      { sql: "DELETE FROM products WHERE id = ? AND user_id = ?", args },
    ],
    "write",
  );
  revalidatePath("/", "layout");
  redirect("/products");
}

const STOCK = `(SELECT COALESCE(SUM(CASE kind WHEN 'buy' THEN qty ELSE -qty END), 0)
  FROM entries WHERE product_id = :product)`;

export async function logEntry(form: FormData): Promise<Result> {
  const user = await requireUser();
  const kind = text(form, "kind");
  const qty = parseQty(text(form, "qty"));
  const price = parseMoney(text(form, "price"));
  const date = text(form, "date");
  if (kind !== "buy" && kind !== "sell") return { error: "Choose buy or sell." };
  const product = await getProduct(user.id, Number(form.get("product")));
  if (!product) return { error: "Choose a product." };
  if (!qty) return { error: "Enter a quantity above zero, with up to 3 decimals." };
  if (price === null) return { error: "Enter the price as a number, such as 12.50." };
  if (!isDate(date)) return { error: "Choose a date." };
  if (date > today(user.timezone)) return { error: "The date can't be in the future." };

  // Stock is checked inside the insert, so two sales at once can't oversell.
  const { rowsAffected } = await run(
    `INSERT INTO entries (user_id, product_id, kind, qty, price, party, note, date)
     SELECT :user, :product, :kind, :qty, :price, :party, :note, :date
     WHERE :kind = 'buy' OR ${STOCK} >= :qty`,
    {
      user: user.id,
      product: product.id,
      kind,
      qty,
      price,
      party: text(form, "party", 120),
      note: text(form, "note", 500),
      date,
    },
  );
  if (!rowsAffected)
    return {
      error: `Only ${quantity(product.stock)} ${product.unit} of ${product.name} in stock. Log a buy first if more came in.`,
    };
  revalidatePath("/", "layout");
  return {
    message: `${kind === "buy" ? "Bought" : "Sold"} ${quantity(qty)} ${product.unit} of ${product.name}.`,
  };
}

export async function deleteEntry(id: number): Promise<Result> {
  const user = await requireUser();
  const [entry] = await all<{ product_id: number }>(
    "SELECT product_id FROM entries WHERE id = ? AND user_id = ?",
    [Number(id), user.id],
  );
  if (entry) {
    const { rowsAffected } = await run(
      `DELETE FROM entries WHERE id = :id AND user_id = :user
         AND (kind = 'sell' OR ${STOCK} >= qty)`,
      { id: Number(id), user: user.id, product: entry.product_id },
    );
    if (!rowsAffected)
      return { error: "Some of this stock is already sold. Delete those sales first." };
  }
  revalidatePath("/", "layout");
  return {};
}
