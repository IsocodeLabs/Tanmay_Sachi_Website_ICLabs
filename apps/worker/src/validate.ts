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

// Hindi figure words as their English forms, so a Hindi draft and an English source compare alike.
// "एक" is left out like "one": it is also "a".
const HINDI: Record<string, string> = {
  दो: "two", तीन: "three", चार: "four", पांच: "five", पाँच: "five", छह: "six", छः: "six", सात: "seven", आठ: "eight", नौ: "nine", दस: "ten", डेढ़: "1.5", ढाई: "2.5",
  ग्यारह: "eleven", बारह: "twelve", पंद्रह: "fifteen", पन्द्रह: "fifteen", बीस: "twenty", तीस: "thirty", चालीस: "forty", पचास: "fifty",
  साठ: "sixty", सत्तर: "seventy", अस्सी: "eighty", नब्बे: "ninety", सौ: "hundred",
  हजार: "thousand", हज़ार: "thousand", लाख: "lakh", करोड़: "crore", प्रतिशत: "percent", फीसदी: "percent", फ़ीसदी: "percent",
  रुपये: "rupees", रुपए: "rupees", रुपयों: "rupees", रुपया: "rupees",
  जनवरी: "january", फरवरी: "february", फ़रवरी: "february", मार्च: "march", अप्रैल: "april", जून: "june", जुलाई: "july", अगस्त: "august",
  सितंबर: "september", सितम्बर: "september", अक्टूबर: "october", अक्तूबर: "october", नवंबर: "november", नवम्बर: "november", दिसंबर: "december", दिसम्बर: "december",
};
const HINDI_WORD = /[\u0900-\u0963\u0971-\u097F]+/g;
// NFD so that ड़ and ज़ match however they were typed.
const HINDI_FORMS = new Map(Object.entries(HINDI).map(([k, v]) => [k.normalize("NFD"), v]));

/**
 * Every figure in a text as comparable tokens: "200000" for a plain number,
 * "₹200000" for an amount, "10%" for a percentage, and month names.
 * Digits, commas (Indian or western grouping), lakh/crore and number words are normalised.
 */
export function figures(text: string): Set<string> {
  let t = text
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(HINDI_WORD, (w) => HINDI_FORMS.get(w.normalize("NFD")) ?? w)
    .toLowerCase()
    .replace(/(?:\b(?:one|a)|(?<![ऀ-ॿ])एक)\s+(?=(?:thousand|lakhs?|lacs?|crores?)\b)/g, "1 ")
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

const ELIGIBILITY_HI = [
  /आप\s+(?:\S+\s+){0,5}(?:पात्र|योग्य|हकदार|हक़दार)/,
  /आपको\s+(?:\S+\s+){0,10}(?:मिलेगा|मिलेगी|मिलेंगे|मिलेंगी|मिल\s+सक)/,
  /गारंटी|गारन्टी/,
  /निश्चित\s+रूप\s+से/,
];

/** Returns why the draft must be rejected, or null when it passes every check. */
export function rejectReason(draft: string, source: string, language: "en" | "hi" = "en"): string | null {
  const text = draft.trim();
  if (!text) return "empty draft";
  if (text.length > MAX_SUMMARY_CHARS) return `draft longer than ${MAX_SUMMARY_CHARS} characters`;
  const devanagari = text.match(/[ऀ-ॿ]/g)?.length ?? 0;
  if (language === "en" && devanagari) return "draft is not English";
  // Scheme names and acronyms may stay in Latin letters.
  if (language === "hi" && devanagari <= (text.match(/[a-z]/gi)?.length ?? 0)) return "draft is not Hindi";
  const phrase = (language === "hi" ? ELIGIBILITY_HI : ELIGIBILITY).find((re) => re.test(text));
  if (phrase) return `eligibility language: "${text.match(phrase)![0]}"`;
  const known = figures(source);
  const unknown = [...figures(text)].filter((f) => !known.has(f));
  // "May" is not compared in English, where it is also a verb; मई is only ever the month.
  if (language === "hi" && /(?<![ऀ-ॿ])मई(?![ऀ-ॿ])/.test(text) && !/\bmay\b|मई/i.test(source)) unknown.push("may");
  // साढ़े तीन is three and a half; not worked out, so never trusted.
  if (language === "hi" && /साढ़े|सवा|पौने/.test(text.normalize("NFD"))) unknown.push("a spoken fraction");
  if (unknown.length) return `figures not in the source: ${unknown.join(", ")}`;
  return null;
}
