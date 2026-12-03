import { readFile } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ADAPTERS, skipReason } from "./adapters/index.ts";
import { COMPARED, diffScheme, hashOf, type StoredScheme } from "./diff.ts";
import { politeClient } from "./http.ts";
import type { NormalisedScheme, RecordMeta, SignalItem, SourceRow } from "./types.ts";

type Db = SupabaseClient;
type Result = { data: unknown; error: { message: string } | null };
type Counts = Record<"fetched" | "new" | "changed" | "conflict" | "disappeared" | "signals" | "unchanged" | "errors", number>;

const FIXTURES = new URL("../fixtures/", import.meta.url);
const STALE_MS = 36 * 3_600_000; // §8.9: alert after 36 hours without success

function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Run every enabled source once (or only the adapter keys given) and record it in job_runs. */
export async function runOnce(db: Db, { only = [] as string[], fixtures = false } = {}) {
  const job = must<{ id: string }>(await db.from("job_runs").insert({ job: "ingest", detail: { only, fixtures } }).select("id").single());
  const detail: Record<string, unknown> = { fixtures };
  let status: "succeeded" | "failed" | "skipped" = "skipped";
  try {
    const flag = must<{ enabled: boolean } | null>(await db.from("feature_flags").select("enabled").eq("key", "live_ingestion").maybeSingle());
    if (!flag?.enabled) {
      detail.reason = "live_ingestion feature flag is off";
    } else {
      const sources = must<SourceRow[]>(await db.from("sources").select("*").order("adapter_key"));
      for (const s of sources) {
        if (only.length && !only.includes(s.adapter_key)) continue;
        const why = skipReason(s);
        if (why) {
          detail[s.adapter_key] = { status: "skipped", reason: why };
          continue;
        }
        const r = await runSource(db, s, fixtures);
        detail[s.adapter_key] = r;
        status = status === "failed" || r.status === "failed" ? "failed" : "succeeded";
      }
    }
  } catch (e) {
    status = "failed";
    detail.error = message(e);
  }
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}

async function runSource(db: Db, source: SourceRow, fixtures: boolean) {
  const adapter = ADAPTERS[source.adapter_key]!;
  const startedAt = new Date().toISOString();
  const run = must<{ id: string }>(await db.from("source_runs").insert({ source_id: source.id }).select("id").single());
  const counts: Counts = { fetched: 0, new: 0, changed: 0, conflict: 0, disappeared: 0, signals: 0, unchanged: 0, errors: 0 };
  let error: string | null = null;
  try {
    const body = await adapter.fetch({
      source,
      fixtures,
      fetchText: politeClient(),
      readFixture: (name) => readFile(new URL(name, FIXTURES), "utf8"),
    });
    const meta: RecordMeta = { source_name: source.name, licence: source.licence, fetched_at: startedAt };
    if (adapter.kind === "catalogue") {
      const { records, errors } = adapter.parse(body, meta);
      Object.assign(counts, { fetched: records.length, errors: errors.length });
      if (errors.length) error = errors.slice(0, 20).join("; ");
      await compareCatalogue(db, source, run.id, records, counts);
      // Only a clean, non-empty listing can tell us something has gone.
      if (!errors.length && records.length) await markDisappeared(db, source, startedAt, counts);
    } else {
      const { records, errors } = adapter.parse(body, meta);
      Object.assign(counts, { fetched: records.length, errors: errors.length });
      if (errors.length) error = errors.slice(0, 20).join("; ");
      await applySignals(db, source, run.id, records, counts);
    }
  } catch (e) {
    error = message(e);
    counts.errors++;
    const failedAt = new Date().toISOString();
    const stale = !source.last_success_at || Date.parse(failedAt) - Date.parse(source.last_success_at) > STALE_MS;
    must(await db.from("source_runs").update({ status: "failed", finished_at: failedAt, counts, error }).eq("id", run.id));
    must(await db.from("sources").update({ health_status: stale ? "failing" : "degraded" }).eq("id", source.id));
    return { status: "failed" as const, counts, error };
  }
  const finishedAt = new Date().toISOString();
  must(await db.from("source_runs").update({ status: "succeeded", finished_at: finishedAt, counts, error }).eq("id", run.id));
  must(await db.from("sources").update({ health_status: counts.errors ? "degraded" : "healthy", last_success_at: finishedAt }).eq("id", source.id));
  return { status: "succeeded" as const, counts, error };
}

/** Store the record and return its row id with the hash it had before this run ('' when new). */
async function upsertRecord(db: Db, source: SourceRow, externalId: string) {
  const now = new Date().toISOString();
  const found = must<{ id: string; current_hash: string } | null>(
    await db.from("source_records").select("id, current_hash").eq("source_id", source.id).eq("external_id", externalId).maybeSingle(),
  );
  if (found) {
    must(await db.from("source_records").update({ last_seen_at: now }).eq("id", found.id));
    return { id: found.id, prevHash: found.current_hash };
  }
  const row = must<{ id: string }>(
    await db.from("source_records").insert({ source_id: source.id, external_id: externalId, current_hash: "" }).select("id").single(),
  );
  return { id: row.id, prevHash: "" };
}

/** Save the new raw version and move the record's hash on. Done last, so a crash re-runs the comparison. */
async function saveVersion(db: Db, recordId: string, runId: string, hash: string, payload: unknown) {
  must(await db.from("source_record_versions").upsert({ record_id: recordId, run_id: runId, content_hash: hash, payload }, { onConflict: "record_id,content_hash", ignoreDuplicates: true }));
  must(await db.from("source_records").update({ current_hash: hash }).eq("id", recordId));
}

/** Insert a review-queue entry unless one with the same content hash already exists for the record (safe re-runs). */
async function raise(db: Db, row: { kind: string; scheme_id: string | null; source_record_id: string; detail: Record<string, unknown> & { hash: string } }) {
  const dup = must<unknown[]>(
    await db.from("change_signals").select("id").eq("source_record_id", row.source_record_id).eq("kind", row.kind).eq("detail->>hash", row.detail.hash).limit(1),
  );
  if (dup.length) return false;
  must(await db.from("change_signals").insert(row));
  return true;
}

// shortcut: loads every scheme and every accepted signal link per run, and queries per record; fine for a few thousand schemes, batch when it is not.
async function loadSchemes(db: Db) {
  const cols = ["id", "slug", "source_record_id", ...COMPARED].join(", ");
  const schemes = must<(StoredScheme & { slug: string; source_record_id: string | null })[]>(await db.from("schemes").select(cols));
  // A scheme created by approving a "new" signal is linked to its record through that signal.
  const accepted = must<{ source_record_id: string; scheme_id: string }[]>(
    await db.from("change_signals").select("source_record_id, scheme_id").eq("status", "accepted").not("source_record_id", "is", null).not("scheme_id", "is", null),
  );
  const byId = new Map(schemes.map((s) => [s.id, s]));
  const byRecord = new Map<string, StoredScheme>();
  for (const s of schemes) if (s.source_record_id) byRecord.set(s.source_record_id, s);
  for (const a of accepted) if (!byRecord.has(a.source_record_id) && byId.has(a.scheme_id)) byRecord.set(a.source_record_id, byId.get(a.scheme_id)!);
  return { schemes, byRecord, bySlug: new Map(schemes.map((s) => [s.slug, s])) };
}

async function compareCatalogue(db: Db, source: SourceRow, runId: string, records: NormalisedScheme[], counts: Counts) {
  const { byRecord, bySlug } = await loadSchemes(db);
  for (const rec of records) {
    const hash = hashOf(rec);
    const { id, prevHash } = await upsertRecord(db, source, rec.external_id);
    if (prevHash === hash) {
      counts.unchanged++;
      continue;
    }
    const previous = prevHash
      ? (must<{ payload: NormalisedScheme } | null>(
          await db.from("source_record_versions").select("payload").eq("record_id", id).eq("content_hash", prevHash).maybeSingle(),
        )?.payload ?? null)
      : null;
    const stored = byRecord.get(id) ?? bySlug.get(rec.slug) ?? null;
    const diff = diffScheme(rec, stored, previous);
    if (diff) {
      const raised = await raise(db, {
        kind: diff.kind,
        scheme_id: stored?.id ?? null,
        source_record_id: id,
        detail: { hash, proposed: diff.proposed, fields: diff.fields, source: source.adapter_key, run_id: runId },
      });
      if (raised) counts[diff.kind]++;
    } else counts.unchanged++;
    await saveVersion(db, id, runId, hash, rec);
  }
}

/** Records of this source not seen in a complete listing, and linked to a scheme, go to review (never unpublished here). */
async function markDisappeared(db: Db, source: SourceRow, startedAt: string, counts: Counts) {
  const gone = must<{ id: string; current_hash: string }[]>(
    await db.from("source_records").select("id, current_hash").eq("source_id", source.id).lt("last_seen_at", startedAt),
  );
  if (!gone.length) return;
  const { byRecord } = await loadSchemes(db);
  for (const r of gone) {
    const scheme = byRecord.get(r.id);
    if (!scheme) continue;
    const raised = await raise(db, {
      kind: "disappeared",
      scheme_id: scheme.id,
      source_record_id: r.id,
      // Nothing proposed: approving re-confirms the scheme after checking the official page; dismissing records why.
      detail: { hash: `gone:${r.current_hash}`, proposed: {}, source: source.adapter_key, note: `No longer listed by ${source.name}. Check the official page.` },
    });
    if (raised) counts.disappeared++;
  }
}

/** PIB items that mention a scheme by name raise its review priority; they never create or edit schemes. */
async function applySignals(db: Db, source: SourceRow, runId: string, items: SignalItem[], counts: Counts) {
  const schemes = must<{ id: string; title: string }[]>(await db.from("schemes").select("id, title").eq("is_published", true));
  for (const item of items) {
    const hash = hashOf(item);
    const { id, prevHash } = await upsertRecord(db, source, item.external_id);
    if (prevHash === hash) {
      counts.unchanged++;
      continue;
    }
    const title = item.title.toLowerCase();
    for (const s of schemes) {
      // shortcut: plain title match; tune against real feed items once the feed is confirmed.
      if (s.title.length < 8 || !title.includes(s.title.toLowerCase())) continue;
      const raised = await raise(db, {
        kind: "changed",
        scheme_id: s.id,
        source_record_id: id,
        detail: { hash: `${hash}:${s.id}`, proposed: {}, priority: "high", reason: "pib_mention", source: source.adapter_key, run_id: runId, pib: item },
      });
      if (raised) counts.signals++;
    }
    await saveVersion(db, id, runId, hash, item);
  }
}
