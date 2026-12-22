import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDate } from "./date.ts";

test("formats dates for both locales", () => {
  assert.equal(formatDate("2026-08-28"), "28 Aug 2026");
  assert.equal(formatDate("2026-08-28", "hi"), "28 अग॰ 2026");
  assert.equal(formatDate("2026-08-14", "en", { month: "long" }), "14 August 2026");
  assert.equal(formatDate("2026-08-14", "en", { day: undefined }), "Aug 2026");
});

test("uses the India calendar day, not the server's", () => {
  // 20:00 UTC on the 27th is 01:30 IST on the 28th.
  assert.equal(formatDate("2026-08-27T20:00:00Z"), "28 Aug 2026");
});
