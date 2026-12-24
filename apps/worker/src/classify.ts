import type { NormalisedScheme } from "./types.ts";

/**
 * Women-relevance classification (TDD §8.5). A suggestion only: the engine stores it beside
 * `proposed` in the change signal, never in it, so approving a change cannot set
 * schemes.women_relevance. A person chooses that value in the scheme editor.
 */

/** Tag spellings that mean the same thing (§8.5 step 1). */
const TAG_ALIASES: Record<string, string> = { woman: "women", women: "women", girl: "girl child", girls: "girl child", "girl child": "girl child" };
const WOMEN_TAGS = new Set(["women", "girl child"]);

export function normaliseTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const out = tags.map((t) => String(t).replace(/\s+/g, " ").trim().toLowerCase()).filter(Boolean).map((t) => TAG_ALIASES[t] ?? t);
  return [...new Set(out)].sort();
}

const CATEGORY = /\b(wom[ae]n|girls?|girl child)\b/i;
const EN_KEYWORD = /\b(wom[ae]n|girls?|female|widows?|daughters?|mothers?|pregnant)\b/gi;
// Negation in English comes before the word: "not for women", "except women", "excluding girls" (but not "not only for women").
const EN_NEGATION = /\b(not(?!\s+only)|except|excluding|other than|non)\b[\s-]+(\w+\s+){0,2}$/i;

/**
 * For Foundation review: Hindi words used to spot women-relevant eligibility text, and the
 * negations that cancel them. Kept to very common standard words; used only for matching,
 * never shown publicly. Matched as substrings, so inflected forms (e.g. महिलाओं) also count.
 */
export const HINDI_TERMS_FOR_FOUNDATION_REVIEW = {
  keywords: ["महिला", "स्त्री", "बालिका"],
  // Hindi negation follows the noun: "महिलाओं के अलावा", "महिलाओं को छोड़कर", "महिलाओं के लिए नहीं".
  negationsAfter: ["के अलावा", "को छोड़कर", "नहीं"],
} as const;

export interface WomenRelevance {
  score: number;
  /** score >= 2: at least a tag or a category, or two separate text mentions. */
  likely: boolean;
  reasons: string[];
}

/** Text mentions outside a negation, plus the negated ones so the reviewer can see them. */
function keywords(text: string) {
  const hits: string[] = [];
  const negated: string[] = [];
  for (const m of text.matchAll(EN_KEYWORD)) {
    (EN_NEGATION.test(text.slice(Math.max(0, m.index - 30), m.index)) ? negated : hits).push(m[0].toLowerCase());
  }
  const { keywords: hi, negationsAfter } = HINDI_TERMS_FOR_FOUNDATION_REVIEW;
  for (const k of hi) {
    for (let i = text.indexOf(k); i !== -1; i = text.indexOf(k, i + k.length)) {
      // Look a few words past the noun and its inflection, stopping at the end of the clause.
      const after = text.slice(i + k.length, i + k.length + 25).split(/[।.,;]/)[0]!;
      (negationsAfter.some((n) => after.includes(n)) ? negated : hits).push(k);
    }
  }
  return { hits: [...new Set(hits)], negated: [...new Set(negated)] };
}

/** A new catalogue record scoring below this is stored but raises no review signal (WOMEN_SIGNAL_MIN, default 2). */
export const WOMEN_SIGNAL_MIN = Number(process.env.WOMEN_SIGNAL_MIN || 2);
if (Number.isNaN(WOMEN_SIGNAL_MIN)) throw new Error("WOMEN_SIGNAL_MIN must be a number");

/** Changes to schemes we already hold are always reviewed; a new record only when women-relevant enough. */
export const raisesSignal = (kind: string, score: number, min = WOMEN_SIGNAL_MIN) => kind !== "new" || score >= min;

/** Score: category 3 (strong), normalised tag 2 (medium), each distinct text keyword 1 (weak). */
export function classifyWomenRelevance(rec: Pick<NormalisedScheme, "title" | "category" | "fields" | "source_text">): WomenRelevance {
  const reasons: string[] = [];
  let score = 0;
  if (rec.category && CATEGORY.test(rec.category)) {
    score += 3;
    reasons.push(`category: ${rec.category}`);
  }
  const tags = normaliseTags(rec.fields?.tags).filter((t) => WOMEN_TAGS.has(t));
  if (tags.length) {
    score += 2;
    reasons.push(`tag: ${tags.join(", ")}`);
  }
  const f = rec.fields ?? {};
  const text = [rec.title, f.eligibility, f.description, rec.source_text].filter((v) => typeof v === "string").join(" \n ");
  const { hits, negated } = keywords(text);
  score += hits.length;
  if (hits.length) reasons.push(`text: ${hits.join(", ")}`);
  if (negated.length) reasons.push(`text negated, not counted: ${negated.join(", ")}`);
  return { score, likely: score >= 2, reasons };
}
