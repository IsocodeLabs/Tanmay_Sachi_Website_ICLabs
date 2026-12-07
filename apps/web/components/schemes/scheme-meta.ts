import type { BadgeVariant } from "@/components/ui/primitives";
import type { Locale } from "@/lib/content";
import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";

// Shared by the schemes index and the scheme detail page.

export const STATUS: Record<"open" | "soon" | "changed" | "shut", [string, BadgeVariant]> = {
  open: ["Open", "open"],
  soon: ["Opening soon", "soon"],
  changed: ["Status changed", "chg"],
  shut: ["Closed", "shut"],
};

type Band = { raw_text: string | null; min_paise: number | null; max_paise: number | null };

/** The source's own wording when stored, else the reviewed paise range; nothing when neither exists. */
export function bandText(b: Band, locale: Locale): string | null {
  const rs = (p: number) => formatPaise(p, locale);
  if (b.raw_text) return b.raw_text;
  if (b.min_paise !== null && b.max_paise !== null) return `${rs(b.min_paise)}–${rs(b.max_paise)}`;
  if (b.max_paise !== null) return `up to ${rs(b.max_paise)}`;
  if (b.min_paise !== null) return `from ${rs(b.min_paise)}`;
  return null;
}

type Sourced = { source_name: string | null; licence: string | null; verified_at: string | null };

/** Source, licence and the date a person last verified the record, or that nobody has yet. */
export function sourceLine(s: Sourced, locale: Locale): string {
  return [s.source_name, s.licence, s.verified_at ? `verified ${formatDate(s.verified_at, locale)}` : "not yet verified"].filter(Boolean).join(" · ");
}

type Sync = { sources: string[]; last_sync: string | null; awaiting: number };

/** The sync bar from scheme_sync_public (0021): names only sources that really synced, never a claim nothing backs. */
export function syncFacts(sync: Sync | null, locale: Locale): { from: string; facts: string[] } {
  const facts: string[] = [];
  if (sync?.last_sync) facts.push(`Last sync: ${formatDate(sync.last_sync, locale, { month: "short", hour: "2-digit", minute: "2-digit" })} IST`);
  if (sync) facts.push(`${sync.awaiting} awaiting review`);
  return { from: sync?.sources.length ? `Synced from ${sync.sources.join(", ")}` : "Added by our team from official sources", facts };
}
