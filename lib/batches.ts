export type Movement = {
  kind: "sell" | "buy" | "return" | "damage";
  date: string;
  qty: number;
  expiry: string | null;
};
type Batch = { expiry: string | null; qty: number };

/**
 * Works out which batches are still in stock by replaying movements, oldest first.
 * Sales take the batch that expires soonest but hasn't expired yet, then undated
 * stock. Damaged goods take the soonest expiry first, expired or not.
 */
export function batchesLeft(movements: Movement[]): Batch[] {
  const batches: Batch[] = [];
  let short = 0; // Sold before the purchase was logged as arriving.
  for (const { kind, date, qty, expiry } of movements) {
    let left = qty;
    if (kind === "buy" || kind === "return") {
      const covered = Math.min(short, left);
      short -= covered;
      if (left > covered) batches.push({ expiry, qty: left - covered });
      continue;
    }
    const rank = (batch: Batch) => {
      if (!batch.expiry) return "9998";
      return kind === "sell" && batch.expiry < date ? `9999${batch.expiry}` : batch.expiry;
    };
    for (const batch of batches.toSorted((a, b) => (rank(a) < rank(b) ? -1 : 1))) {
      const taken = Math.min(batch.qty, left);
      batch.qty -= taken;
      left -= taken;
    }
    short += left;
  }
  return batches.filter((batch) => batch.qty > 0);
}
