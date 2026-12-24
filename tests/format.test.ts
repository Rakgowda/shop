import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bucketOf,
  bucketsBetween,
  isDate,
  lineAmounts,
  lineTotal,
  moneyInput,
  monthStart,
  parseMoney,
  parseQty,
  taxWithin,
  today,
} from "../lib/format.ts";

test("parses money into whole minor units", () => {
  assert.equal(parseMoney("12.5"), 1250);
  assert.equal(parseMoney("0.29"), 29);
  assert.equal(parseMoney(" 7 "), 700);
  for (const bad of ["", "-1", "1.234", "1e3", "abc", "."]) assert.equal(parseMoney(bad), null);
});

test("parses quantities to three decimals", () => {
  assert.equal(parseQty("0.1"), 100);
  assert.equal(parseQty("2.125"), 2125);
  assert.equal(parseQty("0.0001"), null);
});

test("line totals round to the nearest minor unit", () => {
  assert.equal(lineTotal(3000, 1999), 5997);
  assert.equal(lineTotal(333, 100), 33);
  assert.equal(moneyInput(5997), "59.97");
});

test("rejects dates that do not exist", () => {
  assert.equal(isDate("2026-02-28"), true);
  assert.equal(isDate("2026-02-30"), false);
  assert.equal(isDate("28/02/2026"), false);
});

test("today follows the shop's time zone", () => {
  const now = new Date("2026-01-01T20:00:00Z");
  assert.equal(today("Asia/Kolkata", now), "2026-01-02");
  assert.equal(today("America/New_York", now), "2026-01-01");
});

test("finds the tax inside an inclusive price", () => {
  assert.equal(taxWithin(11800, 1800), 1800);
  assert.equal(taxWithin(11800, 0), 0);
});

test("groups dates into Monday weeks and months", () => {
  assert.equal(bucketOf("2026-03-01", "week"), "2026-02-23");
  assert.equal(bucketOf("2026-03-02", "week"), "2026-03-02");
  assert.equal(monthStart("2026-01-31", -1), "2025-12-01");
  assert.deepEqual(bucketsBetween("2025-12-15", "2026-02-01", "month"), [
    "2025-12-01",
    "2026-01-01",
    "2026-02-01",
  ]);
});

test("tax can be inside the price or added on top", () => {
  assert.deepEqual(lineAmounts(1000, 10000, 1800, false), { total: 10000, tax: 1525 });
  assert.deepEqual(lineAmounts(1000, 10000, 1800, true), { total: 11800, tax: 1800 });
  assert.deepEqual(lineAmounts(1000, 10000, 0, true), { total: 10000, tax: 0 });
});
