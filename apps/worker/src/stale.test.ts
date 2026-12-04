import { test } from "node:test";
import assert from "node:assert/strict";
import { crossed } from "./stale.ts";

const DAY = 86_400_000;
const verified = "2026-01-01T00:00:00Z";
const at = (days: number) => Date.parse(verified) + days * DAY;

test("fresh before day 75", () => {
  assert.deepEqual(crossed(verified, at(74), null), { remind: false, stale: false });
});

test("reminder after day 75, stale only after day 90 (strict, like the view)", () => {
  assert.deepEqual(crossed(verified, at(75) + 1, at(74)), { remind: true, stale: false });
  assert.deepEqual(crossed(verified, at(90), at(89)), { remind: false, stale: false });
  assert.deepEqual(crossed(verified, at(90) + 1, at(89)), { remind: false, stale: true });
});

test("a threshold is reported once, on the first sweep past it", () => {
  assert.deepEqual(crossed(verified, at(92), at(91)), { remind: false, stale: false });
});

test("first sweep reports everything already past", () => {
  assert.deepEqual(crossed(verified, at(200), null), { remind: true, stale: true });
});

test("a missed sweep is caught up from the last successful one", () => {
  assert.deepEqual(crossed(verified, at(95), at(70)), { remind: true, stale: true });
});
