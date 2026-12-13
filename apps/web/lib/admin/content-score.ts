import { articleBlocks } from "../content/article.ts";

/*
 * Content check for the article and page editors (Agreement cl. 3.5): fixed
 * rules, no AI. Works on any script: words are runs of letters, marks and
 * digits, so Hindi vowel signs stay inside their word.
 */

/** " word word " in one case and one Unicode form, so whole words can be looked up in any script. */
function words(text: string): string {
  return ` ${text.normalize("NFC").replace(/[​-‍]/g, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
}

/** Whether the text holds the whole keyword or phrase. An empty keyword is in nothing. */
export function mentions(text: string | null | undefined, keyword: string): boolean {
  const wanted = words(keyword);
  return wanted.trim() !== "" && words(text ?? "").includes(wanted);
}

// shortcut: one minimum for every article and page; split it by kind if short pages are marked down unfairly.
export const MIN_WORDS = 300;

export type Scored = {
  keyword: string;
  title: string;
  /** An article's summary, or a page's search description. */
  description: string;
  body: string;
  /** Alt text of its image in this language; null when it has no image, and then the check does not count. */
  imageAlt: string | null;
};

export type Check = { label: string; ok: boolean; fix: string };

/** Null until there is a keyword to check for. The score is the share of checks that pass, out of 100. */
export function scoreContent(c: Scored): { score: number; checks: Check[] } | null {
  if (!words(c.keyword).trim()) return null;
  const blocks = articleBlocks(c.body);
  const count = words(blocks.map((b) => b.text).join(" ")).trim().split(" ").filter(Boolean).length;
  const checks: Check[] = [
    { label: "Keyword in the title", ok: mentions(c.title, c.keyword), fix: "Use the keyword in the title." },
    { label: "Keyword in the description", ok: mentions(c.description, c.keyword), fix: c.description.trim() ? "Use the keyword in the description." : "Write a description that uses the keyword." },
    { label: "Keyword in the first paragraph", ok: mentions(blocks.find((b) => !b.heading)?.text, c.keyword), fix: "Use the keyword in the first paragraph of the body." },
    { label: "Keyword in a heading", ok: blocks.some((b) => b.heading && mentions(b.text, c.keyword)), fix: "Use the keyword in at least one heading: a paragraph that starts with ##." },
    { label: "Length", ok: count >= MIN_WORDS, fix: `Write at least ${MIN_WORDS} words. The body has ${count}.` },
  ];
  if (c.imageAlt !== null) {
    checks.push({ label: "Keyword in the image's alt text", ok: mentions(c.imageAlt, c.keyword), fix: "If the keyword describes the image, use it in the alt text, under Media." });
  }
  return { score: Math.round((checks.filter((x) => x.ok).length / checks.length) * 100), checks };
}
