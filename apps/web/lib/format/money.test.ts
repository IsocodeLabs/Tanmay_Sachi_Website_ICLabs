import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPaise, rupeesToPaise } from "./money.ts";

test("rupees to paise without floating point", () => {
  assert.equal(rupeesToPaise("1,30,000"), 13_000_000);
  assert.equal(rupeesToPaise("₹2,500.5"), 250_050);
  assert.equal(rupeesToPaise("0.07"), 7);
  assert.equal(rupeesToPaise("19.99"), 1_999); // 19.99 * 100 is 1998.9999… in floating point
  assert.equal(rupeesToPaise(" 25 "), 2_500);
});

test("rejects anything that is not a non-negative rupee amount", () => {
  for (const bad of ["", "-5", "1.234", "abc", "1e5", "12.", "99999999999999999"]) assert.equal(rupeesToPaise(bad), null, bad);
});

test("formats in Indian grouping", () => {
  assert.equal(formatPaise(13_000_000), "₹1,30,000");
  assert.equal(formatPaise(250_050), "₹2,500.50");
});

test("formats Hindi pages with the same Indian grouping", () => {
  assert.equal(formatPaise(13_000_000, "hi"), "₹1,30,000");
  assert.equal(formatPaise(250_050, "hi"), "₹2,500.50");
});
