import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { all, db, run } from "./db";

const COOKIE = "shop_session";
const SESSION_DAYS = 30;
const derive = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export type User = {
  id: number;
  email: string;
  shop_name: string;
  currency: string;
  timezone: string;
};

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
    `SELECT u.id, u.email, u.shop_name, u.currency, u.timezone
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    [hashToken(token), Date.now()],
  );
  return user ?? null;
});

export async function requireUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/signin");
}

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
  const [updated] = await (await db()).batch(
    [
      {
        sql: `UPDATE users SET password = ? WHERE id = (${RESET_USER}) RETURNING id`,
        args: [hash, ...args],
      },
      { sql: `DELETE FROM sessions WHERE user_id = (${RESET_USER})`, args },
      { sql: "DELETE FROM password_resets WHERE token_hash = ?", args: [args[0]] },
    ],
    "write",
  );
  return updated.rows.length ? Number(updated.rows[0].id) : null;
}
