"use server";

import { revalidatePath } from "next/cache";
import { hashPassword, requireOwner } from "../auth";
import { Problem, run, write } from "../db";
import { attempt, isEmail, isUniqueError, passwordError, readTaxNumber, text } from "../forms";
import { isUpiId } from "../india";
import type { Result } from "../types";

export async function updateShop(form: FormData): Promise<Result> {
  const user = await requireOwner();
  return attempt(async () => {
    const name = text(form, "shop_name", 80);
    const upiId = text(form, "upi_id", 320);
    if (!name) throw new Problem("Enter your shop's name.");
    if (upiId && !isUpiId(upiId)) throw new Problem("Enter your UPI ID like shopname@bank.");
    await run(
      "UPDATE users SET shop_name = ?, address = ?, phone = ?, tax_number = ?, upi_id = ? WHERE id = ?",
      [name, text(form, "address", 300), text(form, "phone", 30), readTaxNumber(form, user.currency), upiId, user.shop_id],
    );
    revalidatePath("/", "layout");
    return { message: "Changes saved." };
  });
}

export async function addStaff(form: FormData): Promise<Result> {
  const user = await requireOwner();
  const name = text(form, "name", 80);
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const manager = text(form, "role") === "manager";
  if (!name) return { error: "Enter their name." };
  if (!isEmail(email)) return { error: "Enter a valid email address." };
  const weak = passwordError(password);
  if (weak) return { error: weak };
  try {
    // Shop name, currency and time zone always come from the owner's account.
    await run(
      `INSERT INTO users (owner_id, name, email, password, manager, shop_name, currency, timezone)
       VALUES (?, ?, ?, ?, ?, '', '', '')`,
      [user.shop_id, name, email, await hashPassword(password), manager ? 1 : 0],
    );
  } catch (error) {
    if (isUniqueError(error)) return { error: "That email already has an account." };
    throw error;
  }
  revalidatePath("/settings");
  return { message: `${name} can now sign in with ${email}${manager ? " as a manager" : ""}.` };
}

/** Applies from the next page they open or button they press. */
export async function setManager(manager: boolean, id: number): Promise<Result> {
  const user = await requireOwner();
  await run("UPDATE users SET manager = ? WHERE id = ? AND owner_id = ?", [manager === true ? 1 : 0, Number(id), user.shop_id]);
  revalidatePath("/settings");
  return { message: manager === true ? "They're now a manager." : "They're no longer a manager." };
}

export async function removeStaff(id: number): Promise<Result> {
  const user = await requireOwner();
  await write(async (tx) => {
    const staff = "(SELECT id FROM users WHERE id = ? AND owner_id = ?)";
    const args = [Number(id), user.shop_id];
    await tx.batch([
      { sql: `DELETE FROM sessions WHERE user_id = ${staff}`, args },
      { sql: `DELETE FROM password_resets WHERE user_id = ${staff}`, args },
      { sql: "UPDATE bills SET created_by = NULL WHERE created_by = ? AND shop_id = ?", args },
      { sql: "DELETE FROM users WHERE id = ? AND owner_id = ?", args },
    ]);
  });
  revalidatePath("/settings");
  return { message: "Staff member removed." };
}
