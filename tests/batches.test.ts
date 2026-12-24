import assert from "node:assert/strict";
import { test } from "node:test";
import { batchesLeft, type Movement } from "../lib/batches.ts";

const move = (kind: Movement["kind"], date: string, qty: number, expiry: string | null = null) => ({
  kind, date, qty, expiry,
});

test("sales before a batch arrives don't use it up", () => {
  assert.deepEqual(
    batchesLeft([
      move("buy", "2026-01-01", 10),
      move("sell", "2026-01-02", 3),
      move("buy", "2026-01-03", 4, "2026-02-01"),
    ]),
    [{ expiry: null, qty: 7 }, { expiry: "2026-02-01", qty: 4 }],
  );
});

test("sells the soonest expiry first, but not expired stock", () => {
  const stock = [
    move("buy", "2026-01-01", 5, "2026-03-01"),
    move("buy", "2026-01-01", 5, "2026-01-10"),
  ];
  assert.deepEqual(batchesLeft([...stock, move("sell", "2026-01-05", 6)]), [
    { expiry: "2026-03-01", qty: 4 },
  ]);
  assert.deepEqual(batchesLeft([...stock, move("sell", "2026-01-20", 5)]), [
    { expiry: "2026-01-10", qty: 5 },
  ]);
  assert.deepEqual(batchesLeft([...stock, move("damage", "2026-01-20", 5)]), [
    { expiry: "2026-03-01", qty: 5 },
  ]);
});

test("a purchase logged after its sale still balances", () => {
  assert.deepEqual(
    batchesLeft([move("sell", "2026-01-01", 2), move("buy", "2026-01-02", 5, "2026-02-01")]),
    [{ expiry: "2026-02-01", qty: 3 }],
  );
});
