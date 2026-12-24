import assert from "node:assert/strict";
import { test } from "node:test";
import { textChanges } from "./text-changes.ts";

test("only the sentences and links that differ are shown", () => {
  const before = "Loans up to 1 lakh. For women. [https://example.invalid/a.pdf] Guide";
  const now = "Loans up to 2 lakh. For women. [https://example.invalid/b.pdf] Guide";
  assert.deepEqual(textChanges(before, now), {
    added: ["Loans up to 2 lakh.", "[https://example.invalid/b.pdf] Guide"],
    removed: ["Loans up to 1 lakh.", "[https://example.invalid/a.pdf] Guide"],
  });
  assert.deepEqual(textChanges(before, before), { added: [], removed: [] });
});
