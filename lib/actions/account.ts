"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  allowAttempt,
  applyPasswordReset,
  checkPassword,
  clearAttempts,
  createResetToken,
  endSession,
  hashPassword,
  startSession,
} from "../auth";
import { all, run } from "../db";
import { isEmail, isUniqueError, passwordError, text } from "../forms";
import { CURRENCIES, today } from "../format";
import { canSendMail, sendResetLink } from "../mail";
import type { Result } from "../types";

export async function signUp(form: FormData): Promise<Result> {
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const shopName = text(form, "shop_name", 80);
  const currency = text(form, "currency");
  let timezone = text(form, "timezone");

  if (!shopName) return { error: "Enter your shop's name." };
  if (!isEmail(email)) return { error: "Enter a valid email address." };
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
  const email = text(form, "email").toLowerCase();
  if (!(await allowAttempt(email)))
    return { error: "Too many tries. Wait 15 minutes, or reset your password." };
  const [user] = await all<{ id: number; password: string }>(
    "SELECT id, password FROM users WHERE email = ?",
    [email],
  );
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!user || !(await checkPassword(password, user.password)))
    return { error: "That email and password don't match an account." };
  await clearAttempts(email);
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
