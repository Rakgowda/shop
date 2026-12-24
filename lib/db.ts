import "server-only";
import { mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { createClient, type Client, type InArgs, type Transaction } from "@libsql/client";
import { MIGRATIONS } from "./migrations";

/** SQLite allows one writer at a time, so wait for a turn instead of failing. */
async function whenFree<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      const code = String((error as { code?: unknown }).code);
      if (attempt >= 150 || !code.startsWith("SQLITE_BUSY")) throw error;
      await sleep(10 + Math.random() * 40);
    }
  }
}

async function migrate(client: Client) {
  await client.execute("CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY)");
  const tx = await client.transaction("write");
  try {
    const { rows } = await tx.execute("SELECT COALESCE(MAX(version), 0) AS version FROM migrations");
    for (let version = Number(rows[0].version); version < MIGRATIONS.length; version++) {
      await tx.batch([
        ...MIGRATIONS[version],
        { sql: "INSERT INTO migrations (version) VALUES (?)", args: [version + 1] },
      ]);
    }
    await tx.commit();
  } finally {
    tx.close();
  }
}

async function connect(): Promise<Client> {
  let url = process.env.DATABASE_URL;
  if (!url) {
    mkdirSync("data", { recursive: true });
    url = "file:data/shop.db";
  }
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  await whenFree(() => migrate(client));
  return client;
}

// Kept on globalThis so dev hot reloads reuse one connection.
const store = globalThis as unknown as { shopDb?: Promise<Client> };

function db(): Promise<Client> {
  store.shopDb ??= connect().catch((error) => {
    store.shopDb = undefined;
    throw error;
  });
  return store.shopDb;
}

export async function run(sql: string, args: InArgs = []) {
  const client = await db();
  return whenFree(() => client.execute({ sql, args }));
}

export async function all<T>(sql: string, args: InArgs = [], tx?: Transaction): Promise<T[]> {
  const { rows } = tx ? await tx.execute({ sql, args }) : await run(sql, args);
  // Plain objects, so rows can be passed to client components.
  return rows.map((row) => ({ ...row })) as T[];
}

/** Runs `work` in one transaction: everything is saved, or nothing if it throws. */
export async function write<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
  const client = await db();
  return whenFree(async () => {
    const tx = await client.transaction("write");
    try {
      const result = await work(tx);
      await tx.commit();
      return result;
    } finally {
      tx.close();
    }
  });
}

/** Thrown inside `write` to undo it and show the message to the person. */
export class Problem extends Error {}
