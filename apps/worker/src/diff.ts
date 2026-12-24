import { createHash } from "node:crypto";
import type { NormalisedScheme } from "./types.ts";

/** Fields the source owns and we compare. fetched_at changes every run, slug is fixed once created. */
export const COMPARED = ["title", "status", "state", "category", "fields", "source_name", "source_url", "licence"] as const;
type Compared = (typeof COMPARED)[number];
export type StoredScheme = { id: string } & Partial<Record<Compared, unknown>>;

/** JSON with sorted keys, so {a,b} and {b,a} compare equal. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

const same = (a: unknown, b: unknown) => stable(a) === stable(b);

/** Content hash of a normalised record; fetched_at is left out so a re-fetch of the same content hashes the same. */
export function hashOf(rec: object): string {
  const { fetched_at: _f, ...content } = rec as Record<string, unknown>;
  return createHash("sha256").update(stable(content)).digest("hex");
}

export interface Diff {
  kind: "new" | "changed" | "conflict";
  /** In public.schemes field names, as public.approve_change_signal expects. */
  proposed: Record<string, unknown>;
  /** Per changed field: what the source said last time, the published value, the new source value. */
  fields: Record<string, { previous_source: unknown; current: unknown; proposed: unknown }>;
}

/**
 * Compare a fresh record with the stored scheme (TDD §8.4).
 * `previous` is what the source said last time. A field the source did not change is
 * left alone even if staff edited it; a field both staff and the source changed is a conflict.
 * Returns null when there is nothing for a person to review.
 */
export function diffScheme(next: NormalisedScheme, stored: StoredScheme | null, previous: NormalisedScheme | null): Diff | null {
  if (!stored) {
    const { external_id: _e, source_text: _t, ...proposed } = next;
    return { kind: "new", proposed, fields: {} };
  }
  const fields: Diff["fields"] = {};
  let conflict = false;
  for (const k of COMPARED) {
    if (same(next[k], stored[k])) continue;
    if (previous && same(previous[k], next[k])) continue; // source unchanged: the difference is a staff edit
    const staffEdited = previous !== null && !same(previous[k], stored[k]);
    conflict ||= staffEdited;
    fields[k] = { previous_source: previous ? previous[k] : null, current: stored[k] ?? null, proposed: next[k] };
  }
  const keys = Object.keys(fields);
  // Nothing to apply, but a person should read what the source now says.
  if (previous?.source_text && next.source_text && previous.source_text !== next.source_text) {
    fields.source_text = { previous_source: previous.source_text, current: null, proposed: next.source_text };
  }
  if (Object.keys(fields).length === 0) return null;
  const proposed: Record<string, unknown> = { fetched_at: next.fetched_at };
  for (const k of keys) proposed[k] = next[k as Compared];
  return { kind: conflict ? "conflict" : "changed", proposed, fields };
}
