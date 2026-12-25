"use server";

import { revalidatePath } from "next/cache";
import { requireManager, requireOwner } from "../auth";
import { Problem, run, write } from "../db";
import { attempt, isUniqueError, readDate, readMethod, readTaxNumber, text } from "../forms";
import { money, parseMoney, today } from "../format";
import { closingFor } from "../closing";
import { getParty } from "../queries";
import type { Result } from "../types";

function readAmount(form: FormData): number {
  const amount = parseMoney(text(form, "amount"));
  if (!amount) throw new Problem("Enter an amount above zero, such as 12.50.");
  return amount;
}

export async function addPayment(form: FormData): Promise<Result> {
  const user = await requireManager();
  return attempt(async () => {
    const amount = readAmount(form);
    const date = readDate(form, user);
    const method = readMethod(form);
    await write(async (tx) => {
      const party = await getParty(user.shop_id, Number(form.get("party")), tx);
      if (!party) throw new Problem("This person no longer exists.");
      if (amount > party.balance)
        throw new Problem(`Only ${money(Math.max(0, party.balance), user.currency)} is owed.`);
      await tx.execute({
        sql: "INSERT INTO payments (party_id, amount, date, note, method) VALUES (?, ?, ?, ?, ?)",
        args: [party.id, amount, date, text(form, "note", 500), method],
      });
    });
    revalidatePath("/", "layout");
    return { message: "Payment recorded." };
  });
}

export async function deletePayment(id: number): Promise<Result> {
  const user = await requireOwner();
  await run(
    "DELETE FROM payments WHERE id = ? AND party_id IN (SELECT id FROM parties WHERE shop_id = ?)",
    [Number(id), user.shop_id],
  );
  revalidatePath("/", "layout");
  return { message: "Payment deleted." };
}

export async function updateParty(form: FormData): Promise<Result> {
  const user = await requireManager();
  return attempt(async () => {
    const name = text(form, "name", 120);
    if (!name) throw new Problem("Enter a name.");
    const args = [name, text(form, "phone", 30), readTaxNumber(form, user.currency), Number(form.get("id")), user.shop_id];
    try {
      await run("UPDATE parties SET name = ?, phone = ?, tax_number = ? WHERE id = ? AND shop_id = ?", args);
    } catch (error) {
      if (isUniqueError(error)) throw new Problem("Someone else already has that name.");
      throw error;
    }
    revalidatePath("/", "layout");
    return { message: "Changes saved." };
  });
}

export async function addExpense(form: FormData): Promise<Result> {
  const user = await requireManager();
  return attempt(async () => {
    const category = text(form, "category", 60);
    if (!category) throw new Problem("Enter what the money was spent on.");
    const args = [user.shop_id, category, readAmount(form), readDate(form, user), text(form, "note", 500), readMethod(form)];
    await run("INSERT INTO expenses (shop_id, category, amount, date, note, method) VALUES (?, ?, ?, ?, ?, ?)", args);
    revalidatePath("/", "layout");
    return { message: "Expense added." };
  });
}

export async function deleteExpense(id: number): Promise<Result> {
  const user = await requireOwner();
  await run("DELETE FROM expenses WHERE id = ? AND shop_id = ?", [Number(id), user.shop_id]);
  revalidatePath("/", "layout");
  return { message: "Expense deleted." };
}

export async function saveClosing(form: FormData): Promise<Result> {
  const user = await requireManager();
  return attempt(async () => {
    const date = readDate(form, user);
    const { current, previous } = await closingFor(user.shop_id, date);
    if (current && user.role !== "owner" && date !== today(user.timezone))
      throw new Problem("Only the shop's owner can change an earlier day's closing.");
    const counted = parseMoney(text(form, "counted"));
    const taken = parseMoney(text(form, "taken") || "0");
    const opening = previous ? 0 : parseMoney(text(form, "opening") || "0");
    if (opening === null) throw new Problem("Enter the cash you started with as a number.");
    if (counted === null) throw new Problem("Enter the cash you counted as a number.");
    if (taken === null || taken > counted) throw new Problem("You can't take out more cash than you counted.");
    await run(
      `INSERT INTO closings (shop_id, date, opening, counted, taken, note) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (shop_id, date) DO UPDATE SET opening = excluded.opening, counted = excluded.counted,
         taken = excluded.taken, note = excluded.note`,
      [user.shop_id, date, opening, counted, taken, text(form, "note", 500)],
    );
    revalidatePath("/", "layout");
    return { message: "Closing saved." };
  });
}

export async function deleteClosing(id: number): Promise<Result> {
  const user = await requireOwner();
  await run("DELETE FROM closings WHERE id = ? AND shop_id = ?", [Number(id), user.shop_id]);
  revalidatePath("/", "layout");
  return { message: "Closing deleted." };
}
