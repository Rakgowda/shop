"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "../auth";
import { Problem, run, write } from "../db";
import { attempt, isUniqueError, readDate, text } from "../forms";
import { money, parseMoney } from "../format";
import { getParty } from "../queries";
import type { Result } from "../types";

function readAmount(form: FormData): number {
  const amount = parseMoney(text(form, "amount"));
  if (!amount) throw new Problem("Enter an amount above zero, such as 12.50.");
  return amount;
}

export async function addPayment(form: FormData): Promise<Result> {
  const user = await requireOwner();
  return attempt(async () => {
    const amount = readAmount(form);
    const date = readDate(form, user);
    await write(async (tx) => {
      const party = await getParty(user.shop_id, Number(form.get("party")), tx);
      if (!party) throw new Problem("This person no longer exists.");
      if (amount > party.balance)
        throw new Problem(`Only ${money(Math.max(0, party.balance), user.currency)} is owed.`);
      await tx.execute({
        sql: "INSERT INTO payments (party_id, amount, date, note) VALUES (?, ?, ?, ?)",
        args: [party.id, amount, date, text(form, "note", 500)],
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
  return {};
}

export async function updateParty(form: FormData): Promise<Result> {
  const user = await requireOwner();
  const name = text(form, "name", 120);
  if (!name) return { error: "Enter a name." };
  try {
    await run("UPDATE parties SET name = ?, phone = ? WHERE id = ? AND shop_id = ?", [
      name,
      text(form, "phone", 30),
      Number(form.get("id")),
      user.shop_id,
    ]);
  } catch (error) {
    if (isUniqueError(error)) return { error: "Someone else already has that name." };
    throw error;
  }
  revalidatePath("/", "layout");
  return { message: "Changes saved." };
}

export async function addExpense(form: FormData): Promise<Result> {
  const user = await requireOwner();
  return attempt(async () => {
    const category = text(form, "category", 60);
    if (!category) throw new Problem("Enter what the money was spent on.");
    const args = [user.shop_id, category, readAmount(form), readDate(form, user), text(form, "note", 500)];
    await run("INSERT INTO expenses (shop_id, category, amount, date, note) VALUES (?, ?, ?, ?, ?)", args);
    revalidatePath("/", "layout");
    return { message: "Expense added." };
  });
}

export async function deleteExpense(id: number): Promise<Result> {
  const user = await requireOwner();
  await run("DELETE FROM expenses WHERE id = ? AND shop_id = ?", [Number(id), user.shop_id]);
  revalidatePath("/", "layout");
  return {};
}
