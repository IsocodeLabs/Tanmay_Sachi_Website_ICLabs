/*
 * Article body and sources (content map GAP 12). The body is plain text with a
 * blank line between paragraphs; a paragraph starting "## " is a section
 * heading, and the contents list is those headings. A paragraph whose lines all
 * start "- " is a list, or "1. " a numbered one; one whose lines all hold " | " is a table, first line the
 * column names. Sources are written one per
 * line as "title | url | date" in the admin and stored as [{title, url, date?}].
 */

export type Block = { heading: false; text: string; items?: string[]; ordered?: boolean; rows?: string[][] } | { heading: true; text: string; id: string };
export type Source = { title: string; url: string; date?: string };

function textBlock(text: string): Block {
  const lines = text.split("\n").map((l) => l.trim());
  if (lines.every((l) => /^-\s+\S/.test(l))) return { heading: false, text, items: lines.map((l) => l.replace(/^-\s+/, "")) };
  if (lines.length > 1 && lines.every((l) => /^\d+\.\s+\S/.test(l))) return { heading: false, text, ordered: true, items: lines.map((l) => l.replace(/^\d+\.\s+/, "")) };
  if (lines.length > 1 && lines.every((l) => l.includes(" | "))) return { heading: false, text, rows: lines.map((l) => l.split(" | ").map((c) => c.trim())) };
  return { heading: false, text };
}

/** Paragraphs and headings in order; headings get ids s1, s2, ... (language-neutral, like the mockup's anchors). */
export function articleBlocks(body: string): Block[] {
  let n = 0;
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (/^##\s+\S/.test(p) ? { heading: true as const, text: p.replace(/^##\s+/, ""), id: `s${++n}` } : textBlock(p)));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isWebUrl(s: string) {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}

/** Parses the admin's sources field; the first bad line is reported by number. */
export function parseSources(text: string): { sources: Source[] } | { error: string } {
  const sources: Source[] = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (!line.trim()) continue;
    const [title = "", url = "", date = "", ...extra] = line.split("|").map((s) => s.trim());
    const where = `Source line ${i + 1}`;
    if (extra.length || !title || title.length > 300) return { error: `${where}: write it as title | web address | date (date optional).` };
    if (!isWebUrl(url)) return { error: `${where}: the web address must start with https:// or http://.` };
    if (date && !(DATE.test(date) && !Number.isNaN(Date.parse(date)))) return { error: `${where}: write the date as YYYY-MM-DD.` };
    sources.push(date ? { title, url, date } : { title, url });
  }
  return { sources };
}

/** The stored list back as editor lines. */
export const sourcesToText = (sources: Source[]) => sources.map((s) => [s.title, s.url, s.date].filter(Boolean).join(" | ")).join("\n");
