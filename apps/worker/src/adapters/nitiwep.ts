import { clean, link, normaliseAll, required, slugify, stateCode } from "../normalise.ts";
import type { CatalogueAdapter } from "../types.ts";

/**
 * NITI Aayog Women Entrepreneurship Platform (TDD §8.3).
 * shortcut: fixture-only. Its pages are script-rendered and may sit behind a protective layer;
 * the data calls those pages make have not been identified, so the record shape below is our
 * fixture's. Confirm the data endpoint, its terms and robots.txt before adding a live fetch.
 */
export const nitiwep: CatalogueAdapter = {
  key: "nitiwep",
  kind: "catalogue",
  async fetch(ctx) {
    if (!ctx.fixtures) throw new Error("NITI WEP data endpoint is not confirmed; run with WORKER_FIXTURES=1");
    return ctx.readFixture("nitiwep.json");
  },
  parse(body, meta) {
    const items = (JSON.parse(body) as { data?: unknown[] }).data ?? [];
    return normaliseAll(items as Record<string, unknown>[], (s) => {
      const title = required(s.schemeTitle, "schemeTitle");
      const slug = slugify(title);
      if (!slug) throw new Error("no usable slug");
      return {
        external_id: required(s.schemeId, "schemeId"),
        slug,
        title,
        status: "open",
        state: stateCode(s.stateName),
        category: clean(s.sector) || null,
        fields: { description: clean(s.about) || null },
        source_name: meta.source_name,
        source_url: link(s.link, "link"),
        licence: meta.licence,
        fetched_at: meta.fetched_at,
      };
    });
  },
};
