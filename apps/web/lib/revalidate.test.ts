import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicPath, secretMatches } from "./revalidate.ts";

test("only the configured secret matches, and nothing does while it is unset", () => {
  assert.equal(secretMatches("abc", "abc"), true);
  for (const [given, expected] of [["abd", "abc"], ["ab", "abc"], ["", "abc"], [null, "abc"], ["abc", undefined], ["", ""], [null, undefined]] as const) {
    assert.equal(secretMatches(given, expected), false, `${given} / ${expected}`);
  }
});

test("only public pages can be refreshed", () => {
  for (const p of ["/en", "/hi", "/en/schemes", "/hi/schemes/pm-mudra-2"]) assert.equal(isPublicPath(p), true, p);
  for (const p of ["/", "/admin", "/english", "/en/", "/en//x", "/en/../admin", "/en/[slug]", "/en/x?y=1", "en", "//en", "/en\n", `/en/${"a".repeat(300)}`, null, 5, ["/en"]]) {
    assert.equal(isPublicPath(p), false, String(p));
  }
});
