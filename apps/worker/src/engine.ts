import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ADAPTERS, skipReason } from "./adapters/index.ts";
import { allRows } from "./all-rows.ts";
import { classifyWomenRelevance, raisesSignal } from "./classify.ts";
import { draftSummary } from "./drafting.ts";
import { COMPARED, diffScheme, hashOf, type Diff, type StoredScheme } from "./diff.ts";
import { politeClient } from "./http.ts";
import type { CatalogueAdapter, FetchContext, NormalisedScheme, RecordMeta, SignalItem, SourceRow } from "./types.ts";

type Db = SupabaseClient;
type Result = { data: unknown; error: { message: string } | null };
type Counts = Record<"fetched" | "new" | "changed" | "conflict" | "disappeared" | "signals" | "unchanged" | "below_threshold" | "errors", number>;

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
    // A mistyped command ends up here as a source; it must not look like a quiet success to the scheduler.
    const unknown = only.filter((key) => !ADAPTERS[key]);
    if (unknown.length) throw new Error(`no such command or source: ${unknown.map((key) => `"${key}"`).join(", ")}`);
    const flag = must<{ enabled: boolean } | null>(await db.from("feature_flags").select("enabled").eq("key", "live_ingestion").maybeSingle());
    if (!flag?.enabled) {
      detail.reason = "live_ingestion feature flag is off";
    } else {
      const sources = must<SourceRow[]>(await db.from("sources").select("*").order("adapter_key"));
      const missing = only.filter((key) => !sources.some((s) => s.adapter_key === key));
      if (missing.length) throw new Error(`not added under Scheme sources: ${missing.map((key) => `"${key}"`).join(", ")}`);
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
  // The last run's error, so a run error is mailed once when it appears and once when it clears (mail.ts). Skipped runs say nothing either way.
  // shortcut: the nightly and hourly runs count as one series, so an error only one of them hits is mailed again after the other succeeds; store which sources a run was for and compare like with like if that gets noisy.
  const last = await db.from("job_runs").select("detail").eq("job", "ingest").neq("id", job.id).in("status", ["succeeded", "failed"]).order("started_at", { ascending: false }).limit(1).maybeSingle();
  const lastError = (last.data as { detail?: { error?: unknown } } | null)?.detail?.error;
  if (typeof lastError === "string") detail.previous_error = lastError;
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}

async function runSource(db: Db, source: SourceRow, fixtures: boolean) {
  const adapter = ADAPTERS[source.adapter_key]!;
  const startedAt = new Date().toISOString();
  // How the last finished run went, so the reviewer hears once when the source stops working and once when it works again.
  const last = must<{ status: "succeeded" | "failed" } | null>(
    await db.from("source_runs").select("status").eq("source_id", source.id).neq("status", "running").order("started_at", { ascending: false }).limit(1).maybeSingle(),
  );
  const previous = last?.status ?? null;
  const run = must<{ id: string }>(await db.from("source_runs").insert({ source_id: source.id }).select("id").single());
  const counts: Counts = { fetched: 0, new: 0, changed: 0, conflict: 0, disappeared: 0, signals: 0, unchanged: 0, below_threshold: 0, errors: 0 };
  let error: string | null = null;
  let refetch: Record<string, unknown> | undefined;
  const fetchText = politeClient(); // one budget per run, shared with any targeted re-fetch
  const readFixture = (name: string) => readFile(new URL(name, FIXTURES), "utf8");
  try {
    const body = await adapter.fetch({ source, fixtures, fetchText, readFixture });
    const meta: RecordMeta = { source_name: source.name, licence: source.licence, fetched_at: startedAt };
    if (adapter.kind === "catalogue") {
      const { records, errors } = adapter.parse(body, meta);
      if (!records.length) throw new Error(`nothing readable in the listing; its format may have changed. ${errors.slice(0, 5).join("; ")}`);
      Object.assign(counts, { fetched: records.length, errors: errors.length });
      if (errors.length) error = errors.slice(0, 20).join("; ");
      await compareCatalogue(db, source, run.id, records, counts);
      // Only a clean listing can tell us something has gone.
      if (!errors.length) await markDisappeared(db, source, startedAt, counts);
    } else {
      const { records, errors } = adapter.parse(body, meta);
      // A feed may be empty; one where no item can be read has changed its format.
      if (!records.length && errors.length) throw new Error(`no item could be read; the format may have changed. ${errors.slice(0, 5).join("; ")}`);
      Object.assign(counts, { fetched: records.length, errors: errors.length });
      if (errors.length) error = errors.slice(0, 20).join("; ");
      const mentioned = await applySignals(db, source, run.id, records, counts);
      if (mentioned.size) refetch = await refetchMentioned(db, run.id, mentioned, { fixtures, fetchText, readFixture });
    }
  } catch (e) {
    error = message(e);
    counts.errors++;
    const failedAt = new Date().toISOString();
    const stale = !source.last_success_at || Date.parse(failedAt) - Date.parse(source.last_success_at) > STALE_MS;
    must(await db.from("source_runs").update({ status: "failed", finished_at: failedAt, counts, error }).eq("id", run.id));
    must(await db.from("sources").update({ health_status: stale ? "failing" : "degraded" }).eq("id", source.id));
    return { status: "failed" as const, counts, error, refetch, previous };
  }
  const finishedAt = new Date().toISOString();
  must(await db.from("source_runs").update({ status: "succeeded", finished_at: finishedAt, counts, error }).eq("id", run.id));
  must(await db.from("sources").update({ health_status: counts.errors ? "degraded" : "healthy", last_success_at: finishedAt }).eq("id", source.id));
  return { status: "succeeded" as const, counts, error, refetch, previous };
}

/** Store the record and return its row id with the hash it had before this run ('' when new). */
async function upsertRecord(db: Db, source: SourceRow, externalId: string) {
  const find = async () => must<{ id: string; current_hash: string } | null>(
    await db.from("source_records").select("id, current_hash").eq("source_id", source.id).eq("external_id", externalId).maybeSingle(),
  );
  let row = await find();
  if (!row) {
    // Another run may store the same record at this moment; then both use the one row.
    must(await db.from("source_records").upsert({ source_id: source.id, external_id: externalId, current_hash: "" }, { onConflict: "source_id,external_id", ignoreDuplicates: true }));
    row = (await find())!;
  }
  must(await db.from("source_records").update({ last_seen_at: new Date().toISOString() }).eq("id", row.id));
  return { id: row.id, prevHash: row.current_hash };
}

/** Save the new raw version and move the record's hash on. Done last, so a crash re-runs the comparison. */
async function saveVersion(db: Db, recordId: string, runId: string, hash: string, payload: unknown) {
  must(await db.from("source_record_versions").upsert({ record_id: recordId, run_id: runId, content_hash: hash, payload }, { onConflict: "record_id,content_hash", ignoreDuplicates: true }));
  must(await db.from("source_records").update({ current_hash: hash }).eq("id", recordId));
}

/**
 * Insert a review-queue entry unless the same one is still waiting (safe re-runs). One already reviewed does not
 * count: the source can go back to earlier content and change again. The id comes from the entry's content and how
 * often it was reviewed before, so two runs at the same moment insert it once.
 */
async function raise(db: Db, row: { kind: string; scheme_id: string | null; source_record_id: string; detail: Record<string, unknown> & { hash: string } }) {
  const earlier = must<{ status: string }[]>(
    await db.from("change_signals").select("status").eq("source_record_id", row.source_record_id).eq("kind", row.kind).eq("detail->>hash", row.detail.hash),
  );
  // A disappearance is looked at again every run, so there a reviewed one counts too.
  if (earlier.some((s) => s.status === "open" || row.kind === "disappeared")) return false;
  const hex = createHash("sha256").update([row.source_record_id, row.kind, row.detail.hash, earlier.length].join("|")).digest("hex");
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  const added = must<unknown[]>(await db.from("change_signals").upsert({ id, ...row }, { onConflict: "id", ignoreDuplicates: true }).select("id"));
  return added.length > 0;
}

// shortcut: loads every scheme and every accepted signal link per run, and queries per record; fine for a few thousand schemes, batch when it is not.
async function loadSchemes(db: Db) {
  const cols = ["id", "slug", "source_record_id", ...COMPARED].join(", ");
  const schemes = await allRows<StoredScheme & { slug: string; source_record_id: string | null }>((from, to) => db.from("schemes").select(cols).order("id").range(from, to));
  // A scheme created by approving a "new" signal is linked to its record through that signal.
  const accepted = await allRows<{ source_record_id: string; scheme_id: string }>((from, to) =>
    db.from("change_signals").select("source_record_id, scheme_id").eq("status", "accepted").not("source_record_id", "is", null).not("scheme_id", "is", null).order("id").range(from, to),
  );
  const byId = new Map(schemes.map((s) => [s.id, s]));
  const byRecord = new Map<string, StoredScheme>();
  for (const s of schemes) if (s.source_record_id) byRecord.set(s.source_record_id, s);
  for (const a of accepted) if (!byRecord.has(a.source_record_id) && byId.has(a.scheme_id)) byRecord.set(a.source_record_id, byId.get(a.scheme_id)!);
  return { schemes, byRecord, bySlug: new Map(schemes.map((s) => [s.slug, s])) };
}

// shortcut: one budget per process, which is one run (run.ts exits after runOnce); move into runOnce if a process ever runs twice.
const draftBudget = { remaining: Number(process.env.DRAFT_CAP ?? 20) };

async function compareCatalogue(db: Db, source: SourceRow, runId: string, records: NormalisedScheme[], counts: Counts) {
  const { byRecord, bySlug } = await loadSchemes(db);
  const { handPicked } = ADAPTERS[source.adapter_key] as CatalogueAdapter;
  for (const rec of records) {
    const hash = hashOf(rec);
    const { id, prevHash } = await upsertRecord(db, source, rec.external_id);
    if (prevHash === hash) {
      counts.unchanged++;
      continue;
    }
    // Entries nobody has reviewed yet that describe older content of this record. What they report is still news.
    const outdated = prevHash
      ? must<{ id: string; detail: { fields?: Diff["fields"] } }[]>(
          await db.from("change_signals").select("id, detail").eq("source_record_id", id).eq("status", "open").in("kind", ["new", "changed", "conflict"]).neq("detail->>hash", hash).order("detected_at", { ascending: false }),
        )
      : [];
    const last = prevHash
      ? (must<{ payload: NormalisedScheme } | null>(
          await db.from("source_record_versions").select("payload").eq("record_id", id).eq("content_hash", prevHash).maybeSingle(),
        )?.payload ?? null)
      : null;
    const reported = outdated.flatMap((s) => Object.entries(s.detail.fields ?? {}).map(([k, f]) => [k, f.previous_source]));
    const previous = last && { ...last, ...Object.fromEntries(reported) };
    const stored = byRecord.get(id) ?? bySlug.get(rec.slug) ?? null;
    const diff = diffScheme(rec, stored, previous);
    const women = classifyWomenRelevance(rec);
    if (diff && !handPicked && !raisesSignal(diff.kind, women.score)) {
      // Women-first catalogue: keep the record (and its hash) but queue nothing; a later content change re-checks it.
      counts.below_threshold++;
    } else if (diff) {
      const draft = diff.kind === "conflict" ? null : await draftSummary(rec, { budget: draftBudget });
      const raised = await raise(db, {
        kind: diff.kind,
        scheme_id: stored?.id ?? null,
        source_record_id: id,
        // Beside `proposed`, never in it: the reviewer picks women_relevance (§8.5) and no unedited AI draft is published (§8.6).
        detail: { hash, proposed: diff.proposed, fields: diff.fields, source: source.adapter_key, run_id: runId, suggestions: { women_relevance: women }, ...(rec.source_text ? { source_text: rec.source_text } : {}), ...(draft && !("rejected" in draft && draft.rejected === "drafting not configured") ? { draft } : {}) },
      });
      if (raised) counts[diff.kind]++;
    } else counts.unchanged++;
    // Approving one of these would publish content the source no longer has.
    if (outdated.length) must(await db.from("change_signals").delete().in("id", outdated.map((s) => s.id)).eq("status", "open"));
    await saveVersion(db, id, runId, hash, rec);
  }
}

/** Records of this source not seen in a complete listing, and linked to a scheme, go to review (never unpublished here). */
async function markDisappeared(db: Db, source: SourceRow, startedAt: string, counts: Counts) {
  const gone = await allRows<{ id: string; current_hash: string; last_seen_at: string }>((from, to) =>
    db.from("source_records").select("id, current_hash, last_seen_at").eq("source_id", source.id).lt("last_seen_at", startedAt).order("id").range(from, to),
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
      detail: { hash: `gone:${r.current_hash}:${r.last_seen_at}`, proposed: {}, source: source.adapter_key, note: `No longer listed by ${source.name}. Check the official page.` },
    });
    if (raised) counts.disappeared++;
  }
}

/**
 * PIB items that mention a scheme by name raise its review priority; they never create or edit schemes.
 * Returns the ids of schemes mentioned by new items, for a targeted re-fetch.
 */
async function applySignals(db: Db, source: SourceRow, runId: string, items: SignalItem[], counts: Counts) {
  const mentioned = new Set<string>();
  const schemes = await allRows<{ id: string; title: string }>((from, to) => db.from("schemes").select("id, title").eq("is_published", true).order("id").range(from, to));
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
      mentioned.add(s.id);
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
  return mentioned;
}

type Linked = { external_id: string; source_id: string };

/** Which catalogue sources to re-fetch, and which of their records, for the mentioned schemes (§8.1, §8.3). Pure. */
export function refetchPlan(mentioned: Iterable<string>, recordOf: Map<string, Linked>, sources: SourceRow[]) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const plan = new Map<string, { source: SourceRow; external_ids: string[] }>();
  const skipped: Record<string, string> = {};
  for (const schemeId of mentioned) {
    const rec = recordOf.get(schemeId);
    const source = rec && byId.get(rec.source_id);
    if (!rec || !source) continue; // not linked to a source record: nothing to re-fetch
    const why = skipReason(source) ?? (ADAPTERS[source.adapter_key]!.kind === "catalogue" ? null : "not a catalogue source");
    if (why) {
      skipped[source.adapter_key] = why;
      continue;
    }
    const entry = plan.get(source.id) ?? { source, external_ids: [] };
    if (!entry.external_ids.includes(rec.external_id)) entry.external_ids.push(rec.external_id);
    plan.set(source.id, entry);
  }
  return { plan: [...plan.values()], skipped };
}

/**
 * Re-fetch the catalogue records behind schemes a PIB item named, in the same run and through the
 * same polite client and budget, so the reviewer sees fresh data next to the high-priority signal.
 * shortcut: adapters only fetch a whole listing, so this fetches the listing once per source and
 * compares just the named records; use a per-record fetch once live adapters have one.
 */
async function refetchMentioned(db: Db, runId: string, mentioned: Set<string>, ctx: Omit<FetchContext, "source">) {
  const { byRecord } = await loadSchemes(db);
  const linked = [...byRecord].filter(([, s]) => mentioned.has(s.id));
  if (!linked.length) return {};
  const rows = must<(Linked & { id: string })[]>(await db.from("source_records").select("id, external_id, source_id").in("id", linked.map(([r]) => r)));
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const sources = must<SourceRow[]>(await db.from("sources").select("*").in("id", [...new Set(rows.map((r) => r.source_id))]));
  // An accepted PIB signal links its own record to the scheme too; that one is not the scheme's catalogue record.
  const signalSources = new Set(sources.filter((s) => ADAPTERS[s.adapter_key]?.kind === "signal").map((s) => s.id));
  const recordOf = new Map<string, Linked>();
  for (const [recordId, s] of linked) {
    const row = rowById.get(recordId);
    if (row && !signalSources.has(row.source_id)) recordOf.set(s.id, row);
  }
  const { plan, skipped } = refetchPlan(mentioned, recordOf, sources);
  const out: Record<string, unknown> = { ...Object.fromEntries(Object.entries(skipped).map(([k, reason]) => [k, { status: "skipped", reason }])) };
  for (const { source, external_ids } of plan) {
    const adapter = ADAPTERS[source.adapter_key] as CatalogueAdapter;
    const counts: Counts = { fetched: 0, new: 0, changed: 0, conflict: 0, disappeared: 0, signals: 0, unchanged: 0, below_threshold: 0, errors: 0 };
    try {
      const body = await adapter.fetch({ ...ctx, source });
      const { records } = adapter.parse(body, { source_name: source.name, licence: source.licence, fetched_at: new Date().toISOString() });
      const wanted = records.filter((r) => external_ids.includes(r.external_id));
      counts.fetched = wanted.length;
      await compareCatalogue(db, source, runId, wanted, counts);
      out[source.adapter_key] = { status: "succeeded", counts, missing: external_ids.filter((id) => !wanted.some((r) => r.external_id === id)) };
    } catch (e) {
      // A failed re-fetch never fails the PIB run: its signals are already raised.
      out[source.adapter_key] = { status: "failed", error: message(e) };
    }
  }
  return out;
}
