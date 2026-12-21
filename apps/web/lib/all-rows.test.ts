import assert from "node:assert/strict";
import { test } from "node:test";
import { allRows } from "./all-rows.ts";

test("every row comes back, however few the API sends at a time, and an error is passed on", async () => {
  const table = Array.from({ length: 2300 }, (_, i) => i);
  const cut = async (from: number, to: number) => ({ data: table.slice(from, Math.min(to + 1, from + 700)), error: null });
  assert.deepEqual(await allRows(cut), { data: table, error: null });
  const error = { message: "gone" };
  assert.equal((await allRows(async (from) => (from ? { data: null, error } : { data: [1], error: null }))).error, error);
});
