import { clean, normaliseAll, required, slugify } from "../normalise.ts";
import type { CatalogueAdapter, NormalisedScheme } from "../types.ts";

const PAGE = "https://www.ncw.gov.in/publications/women-centric-schemes-by-different-ministries-of-government-of-india-goi/";
/** The page lists about 70 schemes; far fewer means it was not read properly, not that the rest are gone. */
const FEWEST = 10;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** The visible text, one line per paragraph or list item. */
function lines(html: string): string {
  return html
    .replace(/\s+/g, " ")
    .replace(/<\/?(?:ol|ul|li|p|div|br)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) =>
      name ? (ENTITIES[name.toLowerCase()] ?? all) : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)))
    .split("\n").map(clean).filter(Boolean).join("\n");
}

/** The contents of each outermost <li>, with any lists nested inside it. */
function listItems(html: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let start = 0;
  for (const m of html.matchAll(/<(\/?)li\b[^>]*>/gi)) {
    if (!m[1]) {
      if (depth++ === 0) start = m.index + m[0].length;
    } else if (--depth === 0) items.push(html.slice(start, m.index));
    if (depth < 0) break;
  }
  if (depth) throw new Error("the Commission's list is broken or cut off");
  return items;
}

/**
 * The bold words an entry starts with, or "" when it starts with ordinary text.
 * One name on the page has its closing bracket just after the bold, another a stray quote mark after the bracket.
 */
function boldName(item: string): string {
  const m = /^\s*<strong>([\s\S]*?)<\/strong>(\)?)/i.exec(item);
  return m ? lines(m[1]! + m[2]!).replace(/[\s:;,.–-]+$/, "").replace(/\)”$/, ")") : "";
}

/**
 * National Commission for Women, "Women Centric Schemes by Different Ministries": one page with a
 * list of ministries, their schemes, and a few lines on each. The wording goes to the reviewer
 * only (source_text), never into `fields`: the Commission asks for permission before reuse.
 */
export const ncw: CatalogueAdapter = {
  key: "ncw",
  kind: "catalogue",
  // The Commission already chose these for women, yet most score below the review threshold: "women" is their only keyword.
  handPicked: true,
  async fetch(ctx) {
    return ctx.fixtures ? ctx.readFixture("ncw.html") : ctx.fetchText(ctx.source.base_url);
  },
  parse(body, meta) {
    // The closing tag must be there too, or half a page would make the other half look withdrawn.
    const list = /<main\b[\s\S]*?(<ol\b[\s\S]*)<\/main>/i.exec(body)?.[1];
    if (!list) throw new Error(`the Commission's page has no list of schemes (page title: "${lines(/<title>([\s\S]*?)<\/title>/i.exec(body)?.[1] ?? "").slice(0, 80) || "none"}"); check the source's address in the admin`);
    const bySlug = new Map<string, NormalisedScheme>();
    const { errors } = normaliseAll(listItems(list), (section) => {
      const ministry = required(boldName(section), "ministry name");
      const entries = listItems(section);
      if (!entries.length) throw new Error(`nothing listed under ${ministry}`);
      for (const entry of entries) {
        const title = boldName(entry);
        const slug = slugify(title);
        if (!slug) continue; // a sentence, not a named scheme
        const text = lines(entry);
        const seen = bySlug.get(slug);
        if (seen) {
          seen.source_text += `\n${ministry}\n${text}`;
          continue;
        }
        bySlug.set(slug, {
          external_id: slug,
          slug,
          title,
          status: "open",
          state: "central",
          category: null,
          fields: { ministry },
          source_name: meta.source_name,
          source_url: PAGE,
          licence: meta.licence,
          fetched_at: meta.fetched_at,
          source_text: text,
        });
      }
    });
    if (bySlug.size < FEWEST) throw new Error(`only ${bySlug.size} schemes could be read from the Commission's page; its layout may have changed. ${errors.slice(0, 5).join("; ")}`);
    return { records: [...bySlug.values()], errors };
  },
};
