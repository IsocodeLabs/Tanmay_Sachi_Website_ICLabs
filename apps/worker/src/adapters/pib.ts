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
 * Reads a standard RSS 2.0 feed from the source's base_url.
 * shortcut: the feed address and its language parameter are not confirmed; staff set base_url
 * in the sources row once verified (fixture until then).
 */
export const pib: SignalAdapter = {
  key: "pib",
  kind: "signal",
  async fetch(ctx) {
    return ctx.fixtures ? ctx.readFixture("pib.xml") : ctx.fetchText(ctx.source.base_url);
  },
  parse(body) {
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
