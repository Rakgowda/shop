import { currentUser } from "@/lib/auth";
import { all } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const [photo] = user
    ? await all<{ data: ArrayBuffer }>(
        "SELECT f.data FROM photos f JOIN products p ON p.id = f.product_id WHERE p.id = ? AND p.shop_id = ?",
        [Number(id) || 0, user.shop_id],
      )
    : [];
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(photo.data, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      // The address changes with every new photo, so this copy never goes stale.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
