import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { all, run, write } from "./db";
import { canManage, type User } from "./types";

const COOKIE = "shop_session";
const SESSION_DAYS = 30;
const derive = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt, 64)).toString("hex")}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(await derive(password, salt, 64), hash);
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = Date.now() + SESSION_DAYS * 86_400_000;
  await run("DELETE FROM sessions WHERE expires_at < ?", [Date.now()]);
  await run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [
    hashToken(token),
    userId,
    expires,
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Based on the request, so sign-in also works over plain http on a shop's own network.
    secure: (await headers()).get("x-forwarded-proto")?.split(",")[0] === "https",
    path: "/",
    expires: new Date(expires),
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE token_hash = ?", [hashToken(token)]);
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [user] = await all<User>(
    `SELECT u.id AS account_id, o.id AS shop_id,
       CASE WHEN u.owner_id IS NULL THEN 'owner' WHEN u.manager THEN 'manager' ELSE 'staff' END AS role,
       u.name, u.email, o.shop_name, o.currency, o.timezone, o.address, o.phone, o.tax_number, o.upi_id
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN users o ON o.id = COALESCE(u.owner_id, u.id)
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    [hashToken(token), Date.now()],
  );
  return user ?? null;
});

export async function requireUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/signin");
}

/** For running the shop day to day, without seeing profit. */
export async function requireManager(): Promise<User> {
  const user = await requireUser();
  if (!canManage(user)) redirect("/");
  return user;
}

/** For profit, settings, and anything that changes or removes past records. */
export async function requireOwner(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "owner") redirect("/");
  return user;
}

const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW_MS = 15 * 60_000;

/** Counts a sign-in attempt before the password is checked. False means wait. */
export async function allowAttempt(email: string): Promise<boolean> {
  const now = Date.now();
  await run("DELETE FROM attempts WHERE reset_at < ?", [now]);
  const [row] = await all<{ count: number }>(
    `INSERT INTO attempts (key, count, reset_at) VALUES (?, 1, ?)
     ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count`,
    [email, now + ATTEMPT_WINDOW_MS],
  );
  return row.count <= MAX_ATTEMPTS;
}

export const clearAttempts = (email: string) => run("DELETE FROM attempts WHERE key = ?", [email]);

const RESET_MS = 3_600_000;

/** Returns a new reset token, or null if one was issued in the last minute. */
export async function createResetToken(userId: number): Promise<string | null> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const { rowsAffected } = await run(
    `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at
     WHERE password_resets.expires_at < ?`,
    [userId, hashToken(token), now + RESET_MS, now + RESET_MS - 60_000],
  );
  return rowsAffected ? token : null;
}

const RESET_USER = "SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?";

export async function isResetTokenValid(token: string): Promise<boolean> {
  return (await all(RESET_USER, [hashToken(token), Date.now()])).length > 0;
}

/** Sets the password, signs out every device and uses up the token, all or nothing. */
export async function applyPasswordReset(token: string, password: string): Promise<number | null> {
  const args = [hashToken(token), Date.now()];
  const hash = await hashPassword(password);
  return write(async (tx) => {
    const [reset] = await all<{ user_id: number }>(RESET_USER, args, tx);
    if (!reset) return null;
    await tx.batch([
      { sql: "UPDATE users SET password = ? WHERE id = ?", args: [hash, reset.user_id] },
      { sql: "DELETE FROM sessions WHERE user_id = ?", args: [reset.user_id] },
      { sql: "DELETE FROM password_resets WHERE user_id = ?", args: [reset.user_id] },
      {
        sql: "DELETE FROM attempts WHERE key = (SELECT email FROM users WHERE id = ?)",
        args: [reset.user_id],
      },
    ]);
    return reset.user_id;
  });
}
