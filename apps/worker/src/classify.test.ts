import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyWomenRelevance as classify, normaliseTags, raisesSignal, WOMEN_SIGNAL_MIN } from "./classify.ts";

const rec = (over: { title?: string; category?: string | null; fields?: Record<string, unknown> }) => ({ title: "Example scheme", category: null, fields: {}, ...over });

test("tags: Woman/Women and Girl/Girl Child each become one", () => {
  assert.deepEqual(normaliseTags(["Women", " woman ", "Girl", "Girl  Child", "Loan"]), ["girl child", "loan", "women"]);
  assert.deepEqual(normaliseTags(undefined), []);
});

test("category is strong, tag medium, text weak", () => {
  assert.deepEqual(classify(rec({ category: "Women and Child Development" })), { score: 3, likely: true, reasons: ["category: Women and Child Development"] });
  assert.deepEqual(classify(rec({ fields: { tags: ["Girl Child"] } })), { score: 2, likely: true, reasons: ["tag: girl child"] });
  const weak = classify(rec({ fields: { description: "Loans for small enterprises run by women." } }));
  assert.equal(weak.score, 1);
  assert.equal(weak.likely, false);
  assert.deepEqual(weak.reasons, ["text: women"]);
});

test("nothing women-related scores 0", () => {
  assert.deepEqual(classify(rec({ category: "Agriculture", fields: { tags: ["Farmer"], description: "Crop insurance." } })), { score: 0, likely: false, reasons: [] });
});

test("English negation is not counted, and is shown to the reviewer", () => {
  for (const description of ["This scheme is not for women.", "Open to all applicants except women.", "Excluding girls and boys under 18."]) {
    const r = classify(rec({ fields: { description } }));
    assert.equal(r.score, 0, description);
    assert.match(r.reasons.join(), /negated/);
  }
  assert.equal(classify(rec({ fields: { description: "Not only for women but also for farmers." } })).score, 1);
});

test("Hindi keywords count, with negation after the noun", () => {
  assert.deepEqual(classify(rec({ fields: { eligibility: "आवेदक महिला होनी चाहिए।" } })).reasons, ["text: महिला"]);
  assert.equal(classify(rec({ fields: { eligibility: "बालिकाओं के लिए छात्रवृत्ति" } })).score, 1);
  const neg = classify(rec({ fields: { eligibility: "यह योजना महिलाओं के लिए नहीं है।" } }));
  assert.equal(neg.score, 0);
  assert.deepEqual(neg.reasons, ["text negated, not counted: महिला"]);
  // A negation in the next clause does not cancel the mention.
  assert.equal(classify(rec({ fields: { eligibility: "महिला उद्यमी, आय सीमा लागू नहीं" } })).score, 1);
});

test("fixture-like record: category, tag and text add up", () => {
  const r = classify(rec({ title: "Example Women Enterprise Loan", category: "Business & Entrepreneurship", fields: { tags: ["Women", "Loan"], description: "Loans for enterprises run by women." } }));
  assert.equal(r.score, 3);
  assert.deepEqual(r.reasons, ["tag: women", "text: women"]);
});

test("a new record raises a signal only at or above WOMEN_SIGNAL_MIN (default 2)", () => {
  assert.equal(WOMEN_SIGNAL_MIN, 2);
  const one = classify(rec({ fields: { description: "Loans for small enterprises run by women." } }));
  const three = classify(rec({ category: "Women and Child Development" }));
  assert.deepEqual([one.score, three.score], [1, 3]);
  assert.equal(raisesSignal("new", one.score), false);
  assert.equal(raisesSignal("new", three.score), true);
});

test("changes to a scheme we already hold are always raised, whatever the score", () => {
  for (const kind of ["changed", "conflict", "disappeared"]) assert.equal(raisesSignal(kind, 0), true, kind);
});
