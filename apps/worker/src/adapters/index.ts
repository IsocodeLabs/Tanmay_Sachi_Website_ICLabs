import type { SourceAdapter, SourceRow } from "../types.ts";
import { myscheme } from "./myscheme.ts";
import { ncw } from "./ncw.ts";
import { nitiwep } from "./nitiwep.ts";
import { mudra, nbcfdc, wcd } from "./official-pages.ts";
import { pib } from "./pib.ts";

/** Keyed by sources.adapter_key. Removing one does not affect the others (TDD §8.2). */
export const ADAPTERS: Record<string, SourceAdapter> = { myscheme, pib, nitiwep, ncw, wcd, nbcfdc, mudra };

/** Why a source must not be fetched this run, or null to go ahead. */
export function skipReason(s: SourceRow): string | null {
  if (!s.is_enabled) return "source is switched off";
  if (s.access_method === "manual") return "manual source: entered by Foundation staff";
  if (/disallow/i.test(s.crawl_policy ?? "")) return "crawl policy does not allow automated access";
  if (!ADAPTERS[s.adapter_key]) return `no adapter for "${s.adapter_key}"`;
  return null;
}
