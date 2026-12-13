import type { SupabaseClient } from "@supabase/supabase-js";

type Result = { data: unknown; error: { message: string } | null };
function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/**
 * Ask the website to re-render the pages waiting in cache_refresh_queue, one at a time (§8.7).
 * A row is marked done only after the site confirms it, so a failed call is retried on the next run.
 */
export async function drainRefreshQueue(
  db: SupabaseClient,
  { siteUrl = process.env.SITE_URL, secret = process.env.REVALIDATE_SECRET, fetchFn = fetch } = {},
) {
  if (!siteUrl || !secret) return { skipped: "SITE_URL or REVALIDATE_SECRET is not set" };
  // shortcut: 500 rows a run; the rest wait for the next run.
  const rows = must<{ id: string; path: string }[]>(
    await db.from("cache_refresh_queue").select("id, path").is("processed_at", null).order("requested_at").limit(500),
  );
  const idsOf = new Map<string, string[]>();
  for (const r of rows) idsOf.set(r.path, [...(idsOf.get(r.path) ?? []), r.id]);

  const out = { refreshed: 0, failed: 0, queued: idsOf.size };
  for (const [path, ids] of idsOf) {
    let status: number | string;
    try {
      const res = await fetchFn(new URL("/api/revalidate", siteUrl), {
        method: "POST",
        headers: { "content-type": "application/json", "x-revalidate-secret": secret },
        body: JSON.stringify({ path }),
        signal: AbortSignal.timeout(15_000),
        redirect: "error", // never carry the secret to another address
      });
      status = res.status;
    } catch (e) {
      status = e instanceof Error ? e.name : "error";
    }
    if (status === 200) {
      must(await db.from("cache_refresh_queue").update({ processed_at: new Date().toISOString() }).in("id", ids));
      out.refreshed++;
      continue;
    }
    out.failed++;
    console.error("page refresh failed", path, status);
    if (status !== 400) break; // 400 is one bad path; anything else is the site or the secret, so the rest would fail too
  }
  return out;
}
