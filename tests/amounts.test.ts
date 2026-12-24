import assert from "node:assert/strict";
import { test } from "node:test";
import { billAmounts, parseDiscount } from "../lib/amounts.ts";
import { isGstin, splitTax, upiLink } from "../lib/india.ts";

const line = (price: number, rate = 0, discount = 0, qty = 1000) => ({ qty, price, rate, discount });

test("tax can be inside the price or added on top", () => {
  const total = (added: boolean, halves: boolean) => {
    const { total, tax } = billAmounts([line(10000, 1800)], 0, { added, halves });
    return { total, tax };
  };
  assert.deepEqual(total(false, false), { total: 10000, tax: 1525 });
  assert.deepEqual(total(true, false), { total: 11800, tax: 1800 });
  // Two equal halves of 7.63.
  assert.deepEqual(total(false, true), { total: 10000, tax: 1526 });
});

test("reads discounts as money or a percentage", () => {
  assert.equal(parseDiscount("", 1000), 0);
  assert.equal(parseDiscount("2.50", 1000), 250);
  assert.equal(parseDiscount("12.5 %", 1000), 125);
  assert.equal(parseDiscount("12.5%", 1000), 125);
  assert.equal(parseDiscount("100%", 1000), 1000);
  for (const bad of ["101%", "10.01", "-1", "x", "%"]) assert.equal(parseDiscount(bad, 1000), null);
});

test("a bill discount comes off before tax and is shared exactly", () => {
  const mode = { added: true, halves: true };
  const { lines, subtotal, total } = billAmounts([line(10000, 1800), line(30000, 500)], 4000, mode);
  assert.equal(subtotal, 40000);
  assert.deepEqual(lines, [{ total: 10620, tax: 1620 }, { total: 28350, tax: 1350 }]);
  assert.equal(total, 38970);
});

test("awkward discounts never lose a paisa or make a line negative", () => {
  for (let discount = 0; discount <= 103; discount++) {
    const { lines, total } = billAmounts([line(1), line(0), line(99), line(3)], discount, {
      added: false,
      halves: false,
    });
    assert.equal(total, 103 - discount);
    assert.ok(lines.every((l) => l.total >= 0));
  }
});

test("checks a GSTIN's last character", () => {
  assert.equal(isGstin("27AAPFU0939F1ZV"), true);
  assert.equal(isGstin("27AAPFU0939F1ZW"), false);
  assert.equal(isGstin("27AAPFU0993F1ZV"), false);
});

test("splits tax by state", () => {
  assert.deepEqual(splitTax(1525, false), { cgst: 763, sgst: 762, igst: 0 });
  assert.deepEqual(splitTax(1525, true), { cgst: 0, sgst: 0, igst: 1525 });
});

test("builds a UPI link", () => {
  assert.equal(
    upiLink("shop@okaxis", "Rao & Sons", 12345, "Bill 3"),
    "upi://pay?pa=shop@okaxis&pn=Rao%20%26%20Sons&am=123.45&cu=INR&tn=Bill%203",
  );
});
