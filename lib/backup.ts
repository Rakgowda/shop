import "server-only";
import type { InValue, Transaction } from "@libsql/client";
import { all, Problem, write } from "./db";
import { CURRENCIES, isDate, today } from "./format";
import type { User } from "./types";

// 2 added bag weights, 3 each product's empty bag weight.
const VERSION = 3;

/** `ref` columns point at another table's row and are renumbered when restored. */
type Column = "int" | "text" | "bags" | "date" | "date?" | { ref: Table | "staff"; optional?: true };
type Table = "products" | "parties" | "bills" | "lines" | "payments" | "expenses" | "closings";

const TABLES: Record<Table, Record<string, Column>> = {
  products: {
    name: "text", sku: "text", barcode: "text", hsn: "text", category: "text", unit: "text",
    buy_price: "int", sell_price: "int", tax_rate: "int", low_stock: "int", bag_tare: "int", notes: "text",
    archived: "int", photo: "int",
  },
  parties: { kind: "text", name: "text", phone: "text", tax_number: "text" },
  bills: {
    kind: "text", number: "int", party_id: { ref: "parties", optional: true }, date: "date",
    note: "text", tax_added: "int", discount: "int", method: "text", state_code: "text",
    party_tax_number: "text", total: "int", paid: "int",
    created_by: { ref: "staff", optional: true },
  },
  lines: {
    bill_id: { ref: "bills" }, product_id: { ref: "products" }, qty: "int", price: "int",
    discount: "int", total: "int", tax_rate: "int", tax: "int", hsn: "text", expiry: "date?",
    bags: "bags", bag_tare: "int",
  },
  payments: { party_id: { ref: "parties" }, amount: "int", date: "date", note: "text", method: "text" },
  expenses: { category: "text", amount: "int", date: "date", note: "text", method: "text" },
  closings: { date: "date", opening: "int", counted: "int", taken: "int", note: "text" },
};
const ORDER = Object.keys(TABLES) as Table[];
const SHOP = ["shop_name", "currency", "timezone", "address", "phone", "tax_number", "upi_id"] as const;

const OWNED: Record<Table, string> = {
  products: "shop_id = :shop",
  parties: "shop_id = :shop",
  bills: "shop_id = :shop",
  lines: "bill_id IN (SELECT id FROM bills WHERE shop_id = :shop)",
  payments: "party_id IN (SELECT id FROM parties WHERE shop_id = :shop)",
  expenses: "shop_id = :shop",
  closings: "shop_id = :shop",
};
const PHOTOS = "product_id IN (SELECT id FROM products WHERE shop_id = :shop)";

/** Everything the shop has logged. Passwords and staff sign-ins are left out. */
export async function createBackup(user: User, withPhotos: boolean) {
  const shop = user.shop_id;
  // One transaction, so a sale logged meanwhile can't be half included.
  return write(async (tx) => {
    const tables: Partial<Record<Table, unknown[]>> = {};
    for (const table of ORDER)
      tables[table] = await all(
        `SELECT id, ${Object.keys(TABLES[table]).join(", ")} FROM ${table} WHERE ${OWNED[table]} ORDER BY id`,
        { shop },
        tx,
      );
    const photos = withPhotos
      ? await all<{ product_id: number; data: ArrayBuffer }>(`SELECT * FROM photos WHERE ${PHOTOS}`, { shop }, tx)
      : [];
    return {
      app: "shop-log",
      version: VERSION,
      created: new Date().toISOString(),
      shop: Object.fromEntries(SHOP.map((key) => [key, user[key]])),
      staff: await all("SELECT id, email FROM users WHERE id = :shop OR owner_id = :shop", { shop }, tx),
      tables,
      photos: photos.map(({ product_id, data }) => ({ product_id, data: Buffer.from(data).toString("base64") })),
    };
  });
}

const INVALID = "This isn't a complete Shop log backup. Nothing was changed.";
type Row = Record<string, unknown>;

function rowsOf(value: unknown): Row[] {
  if (!Array.isArray(value) || !value.every((row) => row && typeof row === "object")) throw new Problem(INVALID);
  return value;
}

function valueOf(value: unknown, type: Exclude<Column, object>): InValue {
  if (type === "int" && Number.isSafeInteger(value) && Number(value) >= 0) return Number(value);
  if (type === "text" && typeof value === "string") return value;
  if (type === "bags" && typeof value === "string" && /^(\d{1,12}( \d{1,12})*)?$/.test(value)) return value;
  if (type === "date?" && value === null) return null;
  if (type.startsWith("date") && typeof value === "string" && isDate(value)) return value;
  throw new Problem(INVALID);
}

async function inBatches(tx: Transaction, statements: { sql: string; args: InValue[] }[]) {
  const ids: number[] = [];
  for (let start = 0; start < statements.length; start += 500)
    for (const result of await tx.batch(statements.slice(start, start + 500)))
      ids.push(Number(result.lastInsertRowid));
  return ids;
}

/** Replaces all of the shop's records with the backup, or changes nothing if any of it is wrong. */
export async function restoreBackup(user: User, backup: unknown) {
  const file = (backup ?? {}) as Row;
  if (file.app !== "shop-log") throw new Problem(INVALID);
  if (!Number.isInteger(file.version) || Number(file.version) < 1) throw new Problem(INVALID);
  if (Number(file.version) > VERSION) throw new Problem("This backup is from a newer version of Shop log. Update first.");
  const details = (file.shop ?? {}) as Record<(typeof SHOP)[number], string>;
  try {
    if (!Object.hasOwn(CURRENCIES, details.currency) || !details.shop_name) throw new Error();
    today(details.timezone);
  } catch {
    throw new Problem(INVALID);
  }
  const tables = (file.tables ?? {}) as Row;
  const shop = user.shop_id;
  const version = Number(file.version);
  if (version < 3) tables.products = rowsOf(tables.products).map((product) => ({ bag_tare: 0, ...product }));
  if (version < 2) tables.lines = rowsOf(tables.lines).map((line) => ({ bags: "", bag_tare: 0, ...line }));

  try {
    return await write(async (tx) => {
      // A backup without photos keeps the ones already here. Each has a unique stamp.
      const kept = new Map(
        (
          await all<{ photo: number; data: ArrayBuffer }>(
            "SELECT p.photo, f.data FROM photos f JOIN products p ON p.id = f.product_id WHERE p.shop_id = ?",
            [shop],
            tx,
          )
        ).map(({ photo, data }) => [photo, new Uint8Array(data)]),
      );
      await tx.batch([
        { sql: `DELETE FROM photos WHERE ${PHOTOS}`, args: { shop } },
        // Rows that point at others go first.
        ...(["lines", "payments", "bills", "parties", "products", "expenses", "closings"] as const).map((table) => ({
          sql: `DELETE FROM ${table} WHERE ${OWNED[table]}`,
          args: { shop },
        })),
        {
          sql: `UPDATE users SET ${SHOP.map((key) => `${key} = ?`).join(", ")} WHERE id = ?`,
          args: [...SHOP.map((key) => valueOf(details[key], "text")), shop],
        },
      ]);

      const accounts = new Map(
        (await all<{ id: number; email: string }>("SELECT id, email FROM users WHERE id = :shop OR owner_id = :shop", { shop }, tx))
          .map(({ id, email }) => [email, id]),
      );
      const newIds: Record<string, Map<unknown, number>> = {
        staff: new Map(
          rowsOf(file.staff).flatMap(({ id, email }) => {
            const account = accounts.get(String(email));
            return account ? [[id, account] as const] : [];
          }),
        ),
      };

      for (const table of ORDER) {
        const columns = Object.entries(TABLES[table]);
        const owned = OWNED[table].startsWith("shop_id");
        const names = [...(owned ? ["shop_id"] : []), ...columns.map(([name]) => name)];
        const sql = `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`;
        const rows = rowsOf(tables[table]);
        const ids = await inBatches(
          tx,
          rows.map((row) => ({
            sql,
            args: [
              ...(owned ? [shop] : []),
              ...columns.map(([name, type]) => {
                if (typeof type === "string") return valueOf(row[name], type);
                const id = newIds[type.ref].get(row[name]);
                if (id === undefined && !(type.optional && (row[name] === null || type.ref === "staff")))
                  throw new Problem(INVALID);
                return id ?? null;
              }),
            ],
          })),
        );
        newIds[table] = new Map(rows.map((row, index) => [row.id, ids[index]]));
      }

      const photos = new Map(rowsOf(file.photos).map((row) => [row.product_id, String(row.data)]));
      for (const product of rowsOf(tables.products)) {
        if (!product.photo) continue;
        const id = newIds.products.get(product.id)!;
        const encoded = photos.get(product.id);
        const data = encoded ? new Uint8Array(Buffer.from(encoded, "base64")) : kept.get(Number(product.photo));
        const jpeg = data && data.length <= 400_000 && data[0] === 0xff && data[1] === 0xd8;
        await tx.execute(
          jpeg
            ? { sql: "INSERT INTO photos (product_id, data) VALUES (?, ?)", args: [id, data] }
            : { sql: "UPDATE products SET photo = 0 WHERE id = ?", args: [id] },
        );
      }
      return { products: newIds.products.size, bills: newIds.bills.size };
    });
  } catch (error) {
    // Values the database itself refuses, such as an unknown kind of bill.
    if (String((error as { code?: unknown }).code).startsWith("SQLITE_CONSTRAINT")) throw new Problem(INVALID);
    throw error;
  }
}
