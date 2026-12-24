import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { createBackup, restoreBackup } from "@/lib/backup";
import { Problem } from "@/lib/db";
import { today } from "@/lib/format";

const MAX_BYTES = 100_000_000;
const refuse = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(request: Request) {
  const user = await currentUser();
  if (user?.role !== "owner") return refuse("Sign in as the shop's owner.", 403);
  const backup = await createBackup(user, new URL(request.url).searchParams.get("photos") !== "0");
  const file = await promisify(gzip)(JSON.stringify(backup));
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="shop-backup-${today(user.timezone)}.json.gz"`,
      "Cache-Control": "no-store",
    },
  });
}

async function readBody(request: Request): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.length;
    if (size > MAX_BYTES) throw new Problem("That file is too large.");
    chunks.push(part.value);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: Request) {
  // Another website must not be able to replace a signed-in owner's records.
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin")
    return refuse("Restore from the Settings page.", 403);
  const user = await currentUser();
  if (user?.role !== "owner") return refuse("Sign in as the shop's owner.", 403);
  try {
    const body = await readBody(request);
    let backup: unknown;
    try {
      const json = await promisify(gunzip)(body, { maxOutputLength: 3 * MAX_BYTES });
      backup = JSON.parse(json.toString("utf8"));
    } catch {
      throw new Problem("This isn't a Shop log backup file. Nothing was changed.");
    }
    const { products, bills } = await restoreBackup(user, backup);
    revalidatePath("/", "layout");
    return Response.json({ message: `Restored ${products} products and ${bills} entries.` });
  } catch (error) {
    if (error instanceof Problem) return refuse(error.message, 400);
    throw error;
  }
}
