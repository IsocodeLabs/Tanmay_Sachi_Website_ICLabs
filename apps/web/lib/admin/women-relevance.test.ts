import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestedRelevance } from "./women-relevance.ts";

test("the classifier suggestion preselects the women's-relevance choice", () => {
  assert.equal(suggestedRelevance(undefined, "Loans for women only"), "");
  assert.equal(suggestedRelevance({ score: 1, likely: false }, "Loans for women only"), "");
  assert.equal(suggestedRelevance({ score: 3, likely: true }, "Loans for women only"), "women_priority");
  assert.equal(suggestedRelevance({ score: 5, likely: true }, "Loans for enterprises run by women."), "women_priority");
  assert.equal(suggestedRelevance({ score: 5, likely: true }, "Open only to women applicants."), "women_only");
  assert.equal(suggestedRelevance({ score: 6, likely: true }, "Scholarship exclusively for girls"), "women_only");
  assert.equal(suggestedRelevance({ score: 6, likely: true }, "Not only for women but also farmers"), "women_priority");
});
