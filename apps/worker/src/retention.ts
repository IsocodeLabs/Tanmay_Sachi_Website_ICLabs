import type { SupabaseClient } from "@supabase/supabase-js";

type Result = { data: unknown; error: { message: string } | null };
function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/**
 * Daily deletion of personal details whose period is over (0042). The database decides what is due and deletes it in
 * one transaction; with the `retention_job` switch off it only counts. job_runs gets a count per kind and no personal
 * details; null means the Foundation has set no period for that kind, so it is kept.
 */
export async function runRetention(db: SupabaseClient) {
  const job = must<{ id: string }>(await db.from("job_runs").insert({ job: "retention" }).select("id").single());
  let detail: Record<string, unknown>;
  let status: "succeeded" | "failed" | "skipped" = "succeeded";
  try {
    const { enabled, rows } = must<{ enabled: boolean; rows: Record<string, number | null> }>(await db.rpc("run_retention"));
    if (!enabled) status = "skipped";
    detail = enabled ? { deleted: rows } : { reason: "retention_job feature flag is off", would_delete: rows };
  } catch (e) {
    status = "failed";
    detail = { error: e instanceof Error ? e.message : String(e) };
  }
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}
