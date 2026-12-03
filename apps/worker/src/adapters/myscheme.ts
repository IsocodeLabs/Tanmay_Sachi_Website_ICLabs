import { clean, link, normaliseAll, required, slugify, stateCode } from "../normalise.ts";
import type { CatalogueAdapter } from "../types.ts";

/**
 * myScheme catalogue (TDD §8.3).
 * shortcut: fixture-only. myScheme publishes no public API or licence terms; the record shape
 * below is our fixture's, not myScheme's. Once the Foundation has formal access from Digital
 * India Corporation / MeitY, confirm the index and detail endpoints, their format, the licence
 * and the crawl delay, then add the live fetch here (one index call, detail calls only for new or
 * changed entries, plus a rotating nightly slice).
 */
export const myscheme: CatalogueAdapter = {
  key: "myscheme",
  kind: "catalogue",
  async fetch(ctx) {
    if (!ctx.fixtures) throw new Error("myScheme live access is not confirmed; run with WORKER_FIXTURES=1 or use staff import");
    return ctx.readFixture("myscheme.json");
  },
  parse(body, meta) {
    const items = (JSON.parse(body) as { schemes?: unknown[] }).schemes ?? [];
    return normaliseAll(items as Record<string, unknown>[], (s) => {
      const title = required(s.name, "name");
      const slug = slugify(clean(s.slug) || title);
      if (!slug) throw new Error("no usable slug");
      return {
        external_id: required(s.id, "id"),
        slug,
        title,
        status: "open",
        state: String(s.level).toLowerCase() === "central" ? "central" : stateCode(s.state),
        category: clean(s.category) || null,
        fields: {
          description: clean(s.description) || null,
          ministry: clean(s.ministry) || null,
          tags: Array.isArray(s.tags) ? s.tags.map(clean).filter(Boolean).sort() : [],
        },
        source_name: meta.source_name,
        source_url: link(s.url, "url"),
        licence: meta.licence,
        fetched_at: meta.fetched_at,
      };
    });
  },
};
