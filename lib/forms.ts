import "server-only";
import { Problem } from "./db";
import { isDate, today } from "./format";
import type { Result, User } from "./types";

export const text = (form: FormData, name: string, max = 200) =>
  String(form.get(name) ?? "").trim().slice(0, max);

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export const passwordError = (password: string) =>
  password.length < 8 || password.length > 200
    ? "Use a password of 8 to 200 characters."
    : undefined;

export const isUniqueError = (error: unknown) => String(error).includes("UNIQUE constraint");

export function readDate(form: FormData, user: User): string {
  const date = text(form, "date");
  if (!isDate(date)) throw new Problem("Choose a date.");
  if (date > today(user.timezone)) throw new Problem("The date can't be in the future.");
  return date;
}

/** Turns a Problem into a message for the person. Anything else is a real error. */
export async function attempt(work: () => Promise<Result>): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Problem) return { error: error.message };
    throw error;
  }
}
