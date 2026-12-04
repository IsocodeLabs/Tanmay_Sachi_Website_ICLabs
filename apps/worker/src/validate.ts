/**
 * Guard rails for AI-drafted summaries (TDD §8.6). Pure functions, no I/O.
 * A draft is rejected rather than repaired: a person writes the summary instead.
 */

export const MAX_SUMMARY_CHARS = 600;

const WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
};
const MULTIPLIER: Record<string, number> = { thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7 };
// "May" is left out: as a verb it would reject ordinary sentences.
const MONTHS = ["january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december"];

/**
 * Every figure in a text as comparable tokens: "200000" for a plain number,
 * "₹200000" for an amount, "10%" for a percentage, and month names.
 * Digits, commas (Indian or western grouping), lakh/crore and number words are normalised.
 */
export function figures(text: string): Set<string> {
  let t = text
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .toLowerCase()
    .replace(/\b(?:one|a)\s+(?=(?:thousand|lakhs?|lacs?|crores?)\b)/g, "1 ")
    .replace(new RegExp(`\\b(${Object.keys(WORDS).join("|")})\\b`, "g"), (w) => String(WORDS[w]));
  const out = new Set<string>();
  const re = /(₹|\brs\.?|\binr)?\s*(\d[\d,]*(?:\.\d+)?)(?:\s*(thousand|lakhs?|lacs?|crores?|cr)\b)?(\s*(?:%|per\s?cent\b|percent\b))?(\s*rupees\b)?/g;
  for (const m of t.matchAll(re)) {
    const value = Number(m[2]!.replace(/,/g, "")) * (m[3] ? MULTIPLIER[m[3]]! : 1);
    if (!Number.isFinite(value)) continue;
    const n = String(Math.round(value * 1000) / 1000);
    out.add(n);
    if (m[1] || m[5]) out.add(`₹${n}`);
    if (m[4]) out.add(`${n}%`);
  }
  t = t.replace(re, " ");
  for (const month of MONTHS) if (new RegExp(`\\b${month}\\b`).test(t)) out.add(month);
  return out;
}

// Wording that promises an outcome to the reader. Summaries describe the scheme; they never decide for a person.
const ELIGIBILITY = [
  /\byou(?:\s+are|'re)\s+(?:eligible|entitled|qualified)\b/i,
  /\byou\s+(?:qualify|will\s+qualify)\b/i,
  /\byou\s+(?:will|shall|can)\s+(?:get|receive|be\s+(?:paid|given|granted))\b/i,
  /\bguarantee(?:d|s)?\b/i,
  /\bassured(?:ly)?\b/i,
  /\b(?:sure|certain)\s+to\s+(?:get|receive|qualify)\b/i,
  /\bwill\s+definitely\b/i,
];

/** Returns why the draft must be rejected, or null when it passes every check. */
export function rejectReason(draft: string, source: string): string | null {
  const text = draft.trim();
  if (!text) return "empty draft";
  if (text.length > MAX_SUMMARY_CHARS) return `draft longer than ${MAX_SUMMARY_CHARS} characters`;
  if (/[ऀ-ॿ]/.test(text)) return "draft is not English";
  const phrase = ELIGIBILITY.find((re) => re.test(text));
  if (phrase) return `eligibility language: "${text.match(phrase)![0]}"`;
  const known = figures(source);
  const unknown = [...figures(text)].filter((f) => !known.has(f));
  if (unknown.length) return `figures not in the source: ${unknown.join(", ")}`;
  return null;
}
