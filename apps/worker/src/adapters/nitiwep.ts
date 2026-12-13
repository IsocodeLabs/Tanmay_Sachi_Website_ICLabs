import { clean, link, normaliseAll, required, slugify, stateCode } from "../normalise.ts";
import type { CatalogueAdapter } from "../types.ts";

/**
 * NITI Aayog Women Entrepreneurship Platform (TDD §8.3).
 * shortcut: fixture-only. Read on 2026-12-13: WEP publishes no API and no reuse or copyright
 * policy, and its pages load schemes from an undocumented internal service, so there is no clear
 * permission to read it automatically (details in the README). The record shape below is our
 * fixture's. Add a live fetch once NITI Aayog agrees in writing or publishes a data source.
 */
export const nitiwep: CatalogueAdapter = {
  key: "nitiwep",
  kind: "catalogue",
  async fetch(ctx) {
    if (!ctx.fixtures) throw new Error("NITI WEP has given no permission for automated reading; use staff import, or WORKER_FIXTURES=1 for test data");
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
