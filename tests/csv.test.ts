import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCsv, toCsv } from "../lib/csv.ts";

test("round trips awkward text", () => {
  const rows = [["Name", "Notes"], ['Rice, 5"', "line one\nline two"], ["=SUM(A1)", "-5"]];
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
});

test("text that looks like a formula is made safe, numbers are not touched", () => {
  assert.match(toCsv([["=1+1", -5]]), /'=1\+1,-5/);
});

test("reads semicolon files and skips blank lines", () => {
  assert.deepEqual(parseCsv("a;b\r\n\r\n1;2\n"), [["a", "b"], ["1", "2"]]);
});
