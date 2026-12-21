import assert from "node:assert/strict";
import { test } from "node:test";
import { changeText, overLimit, placeText, usd } from "./ranks.ts";

const at = (position: number | null) => ({ position, url: position ? "https://site.example/" : null, checked_at: "2026-12-21T12:00:00Z", depth: 30 });

test("a smaller position reads as up, and leaving or entering the results is named", () => {
  assert.equal(changeText(at(3)), "First check");
  assert.equal(changeText(at(3), at(8)), "Up 5");
  assert.equal(changeText(at(8), at(3)), "Down 5");
  assert.equal(changeText(at(3), at(3)), "No change");
  assert.equal(changeText(at(null), at(null)), "No change");
  assert.equal(changeText(at(9), at(null)), "Up from outside the first 30");
  assert.equal(changeText(at(null), at(9)), "Down from 9");
  assert.equal(placeText(at(null)), "Not in the first 30");
  assert.equal(placeText(at(4)), "4");
  assert.equal(usd(0.0018 * 3), "US$0.0054");
});

test("a limit of 0 is used up before any price is known, and an exact fit is not", () => {
  assert.equal(overLimit(0, null, 0), true);
  assert.equal(overLimit(0, null, 5), false);
  assert.equal(overLimit(0.0582, 0.0018, 0.06), false); // 0.060000000000000005 in JavaScript
  assert.equal(overLimit(0.0583, 0.0018, 0.06), true);
});
