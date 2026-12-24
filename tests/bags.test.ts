import assert from "node:assert/strict";
import { test } from "node:test";
import { bagsQty, bagsText, bagWeights, packBags, parseBags, unpackBags } from "../lib/bags.ts";

test("reads one bag or several equal ones", () => {
  assert.deepEqual(parseBags("55"), [55000]);
  assert.deepEqual(parseBags(" 54.5 "), [54500]);
  assert.deepEqual(parseBags("50 x 3"), [50000, 50000, 50000]);
  assert.deepEqual(parseBags("50×2"), [50000, 50000]);
  for (const bad of ["", "0", "-5", "abc", "50 x", "x 3", "50 x 0", "50 x 1.5", "50 x 501", "5 x 2 x 2", "1.2345"])
    assert.equal(parseBags(bad), null, bad);
});

test("takes the empty bag off every bag", () => {
  assert.equal(bagsQty([55000, 53000, 54500], 0), 162500);
  assert.equal(bagsQty([55000, 53000, 54500], 500), 161000);
  assert.equal(bagsQty([55000, 500], 500), null);
  assert.equal(bagsQty([100, 200], 0), 300);
});

test("shows the bags on a bill", () => {
  const bags = [55000, 50000, 50000, 54500];
  assert.deepEqual(unpackBags(packBags(bags)), bags);
  assert.deepEqual(unpackBags(""), []);
  assert.equal(bagWeights(bags), "55 + 50 × 2 + 54.5");
  assert.equal(bagsText({ bags: packBags(bags), bag_tare: 500, unit: "kg" }),
    "4 bags: 55 + 50 × 2 + 54.5 kg, less 0.5 kg for each empty bag");
  assert.equal(bagsText({ bags: "55000", bag_tare: 0, unit: "kg" }), "1 bag: 55 kg");
  assert.equal(bagsText({ bags: "", bag_tare: 0, unit: "kg" }), "");
});
