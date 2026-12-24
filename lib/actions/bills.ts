"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner, requireUser } from "../auth";
import { removeBill, saveBill, type BillInput } from "../bills";
import { all, Problem, write } from "../db";
import { attempt, readDate, text } from "../forms";
import { isDate, parseMoney, parseQty } from "../format";
import { isKind, KIND_LABEL, STAFF_KINDS, type Kind, type Result, type User } from "../types";

function readBill(form: FormData, user: User, kind: Kind): BillInput {
  const column = (name: string) => form.getAll(name).map((value) => String(value).trim());
  const [products, qtys, prices, expiries] = ["product", "qty", "price", "expiry"].map(column);
  if (!products.length) throw new Problem("Add at least one item.");
  if (products.length > 200) throw new Problem("Split this into bills of up to 200 items.");

  const lines = products.map((product, index) => {
    const qty = parseQty(qtys[index] ?? "");
    const price = kind === "damage" ? 0 : parseMoney(prices[index] ?? "");
    const expiry = expiries[index] || null;
    if (!Number(product)) throw new Problem("Choose a product for every item.");
    if (!qty) throw new Problem("Enter a quantity above zero, with up to 3 decimals.");
    if (price === null) throw new Problem("Enter each price as a number, such as 12.50.");
    if (expiry && !isDate(expiry)) throw new Problem("Choose a valid expiry date.");
    return { productId: Number(product), qty, price, expiry };
  });

  const payment = text(form, "payment");
  const paid = payment === "later" ? 0 : payment === "part" ? parseMoney(text(form, "paid")) : "full";
  if (paid === null) throw new Problem("Enter the amount paid as a number, such as 12.50.");
  return {
    kind,
    date: readDate(form, user),
    note: text(form, "note", 500),
    party: text(form, "party", 120),
    paid,
    taxAdded: kind !== "damage" && text(form, "tax_added") === "1",
    lines,
  };
}

export async function logBill(form: FormData): Promise<Result> {
  const user = await requireUser();
  return attempt(async () => {
    const kind = text(form, "kind");
    if (!isKind(kind) || (user.role === "staff" && !STAFF_KINDS.includes(kind)))
      throw new Problem("Choose what you're logging.");
    const input = readBill(form, user, kind);
    const billId = await write((tx) => saveBill(tx, user, input));
    revalidatePath("/", "layout");
    return { message: `${KIND_LABEL[kind]} logged.`, billId };
  });
}

async function findKind(user: User, id: number) {
  const [bill] = await all<{ kind: Kind }>("SELECT kind FROM bills WHERE id = ? AND shop_id = ?", [
    id,
    user.shop_id,
  ]);
  if (!bill) throw new Problem("This entry no longer exists.");
  return bill.kind;
}

export async function updateBill(form: FormData): Promise<Result> {
  const user = await requireOwner();
  const id = Number(form.get("id"));
  const result = await attempt(async () => {
    const input = readBill(form, user, await findKind(user, id));
    await write((tx) => saveBill(tx, user, input, id));
    return {};
  });
  if (result.error) return result;
  revalidatePath("/", "layout");
  redirect(`/bills/${id}`);
}

export async function deleteBill(id: number): Promise<Result> {
  const user = await requireOwner();
  const result = await attempt(async () => {
    const kind = await findKind(user, Number(id));
    await write((tx) => removeBill(tx, Number(id), kind));
    return {};
  });
  if (result.error) return result;
  revalidatePath("/", "layout");
  redirect("/log");
}
