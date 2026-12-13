import assert from "node:assert/strict";
import { test } from "node:test";
import { mentions, MIN_WORDS, scoreContent, type Scored } from "./content-score.ts";

const failed = (c: Scored) => scoreContent(c)!.checks.filter((x) => !x.ok).map((x) => x.label);

test("a keyword matches whole words only, in any case and across punctuation", () => {
  assert.ok(mentions("Mudra Loan: how to apply", "mudra loan"));
  assert.ok(mentions("A women-led unit", "women led"));
  assert.ok(!mentions("Loans for all", "loan"));
  assert.ok(!mentions("An article", "art"));
  assert.ok(!mentions("Anything", ""));
  assert.ok(!mentions("Any - thing", "-"));
  assert.ok(!mentions(null, "loan"));
});

test("Hindi matches whole words, with vowel signs, joiners and either Unicode form", () => {
  assert.ok(mentions("महिलाओं के लिए मुद्रा ऋण।", "मुद्रा ऋण"));
  assert.ok(mentions("ऋण, अब आसान", "ऋण"));
  // "कर" (tax) is not in "करना" (to do) or "सरकार" (government), and a word is not cut at its vowel sign.
  assert.ok(!mentions("सरकार को करना है", "कर"));
  assert.ok(!mentions("महिला", "महिल"));
  // ज़ as one code point and as letter + nukta; a zero-width joiner inside a conjunct.
  assert.ok(mentions("कर्ज़ लें", "कर्ज़"));
  assert.ok(mentions("शक्‍ति योजना", "शक्ति"));
});

test("the score rises as each rule is met and every failed check says what to fix", () => {
  const c: Scored = { keyword: "mudra loan", title: "Money", description: "", body: "", imageAlt: null };
  assert.equal(scoreContent({ ...c, keyword: "  " }), null);
  assert.equal(scoreContent(c)!.score, 0);
  assert.ok(scoreContent(c)!.checks.every((x) => x.fix));
  c.title = "A Mudra loan, step by step";
  assert.equal(scoreContent(c)!.score, 20);
  c.description = "What a Mudra loan needs.";
  assert.equal(scoreContent(c)!.score, 40);
  c.body = "## Before a Mudra loan\n\nStart here.";
  assert.deepEqual(failed(c), ["Keyword in the first paragraph", "Length"]);
  c.body = `## Before a Mudra loan\r\n\r\nA Mudra loan starts here. ${"word ".repeat(MIN_WORDS)}`;
  assert.equal(scoreContent(c)!.score, 100);
  // An image counts only when there is one.
  assert.deepEqual(failed({ ...c, imageAlt: "A shop" }), ["Keyword in the image's alt text"]);
  assert.equal(scoreContent({ ...c, imageAlt: "Filling in a Mudra loan form" })!.score, 100);
});

test("Hindi content can reach the full score", () => {
  const body = `मुद्रा ऋण कैसे लें।\n\n## मुद्रा ऋण के कागज़\n\n${"शब्द ".repeat(MIN_WORDS)}`;
  assert.equal(scoreContent({ keyword: "मुद्रा ऋण", title: "मुद्रा ऋण: पहला कदम", description: "मुद्रा ऋण के लिए क्या चाहिए।", body, imageAlt: null })!.score, 100);
});
