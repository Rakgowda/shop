"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lineNet, parseDiscount } from "../amounts";
import { bagsQty, MAX_BAGS, packBags } from "../bags";
import { requireOwner, requireUser } from "../auth";
import { removeBill, saveBill, type BillInput } from "../bills";
import { all, Problem, write } from "../db";
import { flash } from "../flash";
import { attempt, readDate, readMethod, readTaxNumber, text } from "../forms";
import { isDate, lineTotal, parseMoney, parseQty } from "../format";
import { isGst, stateName, stateOf } from "../india";
import { isKind, KIND_LABEL, kindsFor, type Kind, type Result, type User } from "../types";

function readBill(form: FormData, user: User, kind: Kind, editing = false): BillInput {
  const column = (name: string) => form.getAll(name).map((value) => String(value).trim());
  const [products, qtys, prices, discounts, expiries, bagLists, tares] =
    ["product", "qty", "price", "discount", "expiry", "bags", "bag_tare"].map(column);
  if (!products.length) throw new Problem("Add at least one item.");
  if (products.length > 200) throw new Problem("Split this into bills of up to 200 items.");

  const lines = products.map((product, index) => {
    const bags = bagLists[index] ? bagLists[index].split(" ").map((bag) => parseQty(bag) ?? 0) : [];
    const bagTare = bags.length && tares[index] ? parseQty(tares[index]) : 0;
    // Bags decide the quantity, so the two can't disagree.
    const qty = bags.length ? bagsQty(bags, bagTare ?? 0) : parseQty(qtys[index] ?? "");
    const price = kind === "damage" ? 0 : parseMoney(prices[index] ?? "");
    const expiry = expiries[index] || null;
    if (!Number(product)) throw new Problem("Choose a product for every item.");
    if (bagTare === null) throw new Problem("Enter the empty bag's weight as a number, such as 0.5.");
    if (bags.length > MAX_BAGS) throw new Problem(`One item can have up to ${MAX_BAGS} bags.`);
    if (bags.length && !qty) throw new Problem("Check the bag weights. Each bag must weigh more than an empty one.");
    if (!qty) throw new Problem("Enter a quantity above zero, with up to 3 decimals.");
    if (price === null) throw new Problem("Enter each price as a number, such as 12.50.");
    if (expiry && !isDate(expiry)) throw new Problem("Choose a valid expiry date.");
    const discount = kind === "damage" ? 0 : parseDiscount(discounts[index] ?? "", lineTotal(qty, price));
    if (discount === null)
      throw new Problem("Enter each discount as an amount such as 5, or 10%, up to the item's price.");
    return { productId: Number(product), qty, price, discount, expiry, bags: packBags(bags), bagTare };
  });

  if (kind === "damage")
    return {
      kind, date: readDate(form, user), note: text(form, "note", 500), party: "", paid: "full",
      taxAdded: false, discount: 0, method: "", stateCode: "", partyTaxNumber: "", lines,
    };

  const subtotal = lines.reduce((sum, line) => sum + lineNet(line), 0);
  const discount = parseDiscount(text(form, "bill_discount"), subtotal);
  if (discount === null)
    throw new Problem("Enter the bill discount as an amount such as 50, or 10%, up to the bill's total.");
  const gst = isGst(user.currency);
  const stateCode = gst ? text(form, "state_code") : "";
  if (stateCode && !stateName(stateCode)) throw new Problem("Choose a state from the list.");

  const payment = text(form, "payment");
  const paid = payment === "later" ? 0 : payment === "part" ? parseMoney(text(form, "paid")) : "full";
  if (paid === null) throw new Problem("Enter the amount paid as a number, such as 12.50.");
  return {
    kind,
    date: readDate(form, user),
    note: text(form, "note", 500),
    party: text(form, "party", 120),
    paid,
    taxAdded: text(form, "tax_added") === "1",
    discount,
    // Entries from before payment methods were recorded can stay without one.
    method: paid === 0 || (editing && !text(form, "method")) ? "" : readMethod(form),
    stateCode: stateCode === stateOf(user.tax_number) ? "" : stateCode,
    partyTaxNumber: gst ? readTaxNumber(form, user.currency) : "",
    lines,
  };
}

export async function logBill(form: FormData): Promise<Result> {
  const user = await requireUser();
  return attempt(async () => {
    const kind = text(form, "kind");
    if (!isKind(kind) || !kindsFor(user).includes(kind))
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
    const input = readBill(form, user, await findKind(user, id), true);
    await write((tx) => saveBill(tx, user, input, id));
    return {};
  });
  if (result.error) return result;
  revalidatePath("/", "layout");
  await flash("Changes saved.");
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
  await flash("Entry deleted.");
  redirect("/log");
}
