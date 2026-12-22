import assert from "node:assert/strict";
import { test } from "node:test";
import { textLang } from "./content.ts";

test("textLang names the language a text is really in, on Hindi pages only", () => {
  assert.equal(textLang("hi", "Women's self-help groups"), "en");
  assert.equal(textLang("hi", "PMEGP के लिए आवेदन"), "hi");
  assert.equal(textLang("hi", "₹50,000 – 12"), undefined);
  assert.equal(textLang("hi", null), undefined);
  assert.equal(textLang("en", "Women's self-help groups"), undefined);
});
