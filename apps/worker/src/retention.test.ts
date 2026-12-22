import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeDb } from "./fake-db.ts";
import { runRetention } from "./retention.ts";

/** The database giving this answer. What is due, and that nothing goes while the switch is off, is tested in supabase/tests/0032. */
function database(answer: { data: unknown; error: { message: string } | null }) {
  const tables: Record<string, Record<string, unknown>[]> = {};
  const calls: string[] = [];
  const rpc = async (fn: string) => (calls.push(fn), answer);
  return { db: Object.assign(fakeDb(tables), { rpc }) as unknown as SupabaseClient, tables, calls };
}
const rows = { volunteer_applications: 2, enquiries: null };

test("switch off: the run is skipped and job_runs says how many rows it would delete", async () => {
  const f = database({ data: { enabled: false, rows }, error: null });
  const result = await runRetention(f.db);
  assert.deepEqual(result, { status: "skipped", detail: { reason: "retention_job feature flag is off", would_delete: rows } });
  assert.deepEqual(f.calls, ["run_retention"]);
  const { job, status, detail, finished_at } = f.tables.job_runs![0]!;
  assert.deepEqual({ job, status, detail }, { job: "retention", ...result });
  assert.ok(finished_at);
});

test("switch on: job_runs says how many rows were deleted", async () => {
  const f = database({ data: { enabled: true, rows }, error: null });
  assert.deepEqual(await runRetention(f.db), { status: "succeeded", detail: { deleted: rows } });
  assert.equal(f.tables.job_runs![0]!.status, "succeeded");
  assert.deepEqual(Object.keys(f.tables), ["job_runs"]);
});

test("a refusal by the database, or a database without 0042, fails the run and leaves the reason", async () => {
  const f = database({ data: null, error: { message: "Could not find the function public.run_retention" } });
  const result = await runRetention(f.db);
  assert.equal(result.status, "failed");
  assert.deepEqual(f.tables.job_runs![0]!.detail, { error: "Could not find the function public.run_retention" });
});
