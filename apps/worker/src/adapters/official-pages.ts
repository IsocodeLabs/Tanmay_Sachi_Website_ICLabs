import { clean, normaliseAll, slugify } from "../normalise.ts";
import type { CatalogueAdapter } from "../types.ts";

interface Site {
  key: string;
  ministry: string;
  /** The scheme's own text runs from the first match of start to the next match of end. */
  start: RegExp;
  end: RegExp;
  pages: { title: string; url: string }[];
}

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#039": "'" };

/** Keeps link targets, so a replaced guideline PDF counts as a change even when its label stays the same. */
function schemeText(html: string, { start, end }: Site, url: string): string {
  const page = html.replace(/<!--[\s\S]*?-->/g, " ");
  const from = page.search(start);
  const rest = from < 0 ? "" : page.slice(from);
  const text = clean(rest.slice(0, Math.max(0, rest.search(end)))
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<a\b[^>]*?\shref="((?:https?:|\/)[^"]*)"[^>]*>/gi, " [$1] ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#?\w+);/g, (all, e: string) => ENTITIES[e] ?? all));
  // The shortest real page has about 1,000 characters.
  if (text.length < 500) throw new Error(`the scheme text was not found on ${url}; the page may have changed`);
  return text;
}

/** One official page is one scheme, so a change on the page reaches the review queue. */
function officialPages(site: Site): CatalogueAdapter {
  return {
    key: site.key,
    kind: "catalogue",
    handPicked: true,
    async fetch(ctx) {
      const out: { url: string; html: string }[] = [];
      for (const { title, url } of site.pages) {
        out.push({ url, html: await (ctx.fixtures ? ctx.readFixture(`official-${slugify(title)}.html`) : ctx.fetchText(url)) });
      }
      return JSON.stringify(out);
    },
    parse(body, meta) {
      const html = new Map((JSON.parse(body) as { url: string; html: string }[]).map((p) => [p.url, p.html]));
      const parsed = normaliseAll(site.pages, ({ title, url }) => ({
        external_id: url,
        slug: slugify(title),
        title,
        status: "open" as const,
        state: "central",
        category: null,
        fields: { ministry: site.ministry },
        source_name: meta.source_name,
        source_url: url,
        licence: meta.licence,
        fetched_at: meta.fetched_at,
        source_text: schemeText(html.get(url) ?? "", site, url),
      }));
      // Only a failed run is mailed to staff; with so few pages, one unreadable page must not pass as a success.
      if (parsed.errors.length) throw new Error(parsed.errors.join("; "));
      return parsed;
    },
  };
}

/**
 * The missions' menu pages only list sub-page names, so these are the sub-pages that hold the text and guidelines.
 * Stops before "Point Of Contact": staff names and phone numbers are not scheme content.
 */
export const wcd = officialPages({
  key: "wcd",
  ministry: "Ministry of Women and Child Development",
  start: /<h2>\s*Brief\s*<\/h2>/i,
  end: /<h2>\s*Point Of Contact\s*<\/h2>/i,
  pages: [
    { title: "Mission Shakti", url: "https://wcd.gov.in/offerings/mission-shakti-guidelines-for-implementation-mission-shakti" },
    { title: "Mission Vatsalya", url: "https://wcd.gov.in/offerings/mission-vatsalya-scheme" },
    { title: "Mission Saksham Anganwadi & POSHAN 2.0", url: "https://wcd.gov.in/offerings/nutrition-mission-saksham-anganwadi-and-poshan-2-0-mission-saksham-anganwadi-poshan-2-0" },
  ],
});

export const nbcfdc = officialPages({
  key: "nbcfdc",
  ministry: "Ministry of Social Justice and Empowerment",
  start: /<div class="field field--name-body/,
  end: /<\/article>/,
  pages: [
    { title: "NBCFDC Individual Loan Scheme", url: "https://nbcfdc.gov.in/nbcfdc/web/en/individual-loan-scheme" },
    { title: "NBCFDC Group Loan Scheme", url: "https://nbcfdc.gov.in/nbcfdc/web/en/group-loan-scheme" },
  ],
});

/** From the loan categories to the list of purposes, which includes the note on women; the rest is about the company. */
export const mudra = officialPages({
  key: "mudra",
  ministry: "Ministry of Finance",
  start: /<h1>\s*Pradhan Mantri MUDRA Yojana \(PMMY\)/i,
  end: /<h1>\s*MUDRA Card\s*<\/h1>/i,
  pages: [{ title: "Pradhan Mantri MUDRA Yojana", url: "https://www.mudra.org.in/Offerings" }],
});
