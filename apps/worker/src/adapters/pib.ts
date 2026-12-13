import { clean, link, normaliseAll, required } from "../normalise.ts";
import type { SignalAdapter } from "../types.ts";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function text(xml: string, tag: string): string {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(xml);
  if (!m) return "";
  return m[1]!
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) =>
      e[0] === "#" ? String.fromCodePoint(Number(e[1] === "x" || e[1] === "X" ? `0${e.slice(1)}` : e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? all));
}

/**
 * PIB press releases as a change signal: never creates a scheme (TDD §8.3).
 * Reads a standard RSS 2.0 feed from the source's base_url; the address to use is in the README.
 * PIB's items have no date or guid, so the link identifies a release.
 */
export const pib: SignalAdapter = {
  key: "pib",
  kind: "signal",
  async fetch(ctx) {
    return ctx.fixtures ? ctx.readFixture("pib.xml") : ctx.fetchText(ctx.source.base_url);
  },
  parse(body) {
    // PIB serves its error page with status 200, which would otherwise read as "no news" and look healthy.
    if (!/<rss[\s>]/i.test(body)) throw new Error(`PIB did not return an RSS feed (page title: "${clean(text(body, "title")).slice(0, 80) || "none"}"); check the source's address in the admin`);
    const items = body.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
    return normaliseAll(items, (item) => {
      const url = link(text(item, "link"), "link");
      const date = Date.parse(clean(text(item, "pubDate")));
      return {
        external_id: clean(text(item, "guid")) || url,
        title: required(text(item, "title"), "title"),
        url,
        published_at: Number.isNaN(date) ? null : new Date(date).toISOString(),
      };
    });
  },
};
