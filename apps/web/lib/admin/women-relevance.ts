/*
 * Preselects the women's-relevance choice on the review form from the worker's
 * classifier suggestion (TDD §8.5). A starting point only: the reviewer can change
 * it, and must pick one before approving.
 */

export type WomenRelevance = "women_only" | "women_priority" | "general";
type Suggestion = { score: number; likely: boolean } | undefined;

// "only for women", "only to girls", "women only", "exclusively for girls"; not "not only for women".
const WOMEN_ONLY = /(?<!\bnot\s)\b(only ((for|to) )?(women|girls)|(women|girls) only|exclusively for (women|girls))\b/i;

/** likely → women_priority; score ≥ 5 with a women-only phrase → women_only; otherwise no preselection. */
export function suggestedRelevance(s: Suggestion, text: string): WomenRelevance | "" {
  if (!s?.likely) return "";
  return s.score >= 5 && WOMEN_ONLY.test(text) ? "women_only" : "women_priority";
}
