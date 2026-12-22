import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";

// saveProject itself, with Next and the database client replaced: only the calls it makes are looked at.
const web = new URL("../../", import.meta.url);
const stubs: Record<string, string> = {
  "next/cache": "export const revalidatePath = () => {}, revalidateTag = () => {};",
  "next/navigation": "export const redirect = (to) => { throw new Error('redirect ' + to); };",
  "@/lib/supabase/admin": "export const adminDb = async () => globalThis.testDb, requireStaff = async () => ({ id: 'staff' });",
};
registerHooks({
  resolve(name, context, next) {
    if (stubs[name]) return { url: `data:text/javascript,${encodeURIComponent(stubs[name])}`, shortCircuit: true };
    const local = name.startsWith("@/") ? new URL(name.slice(2), web) : name.startsWith(".") && context.parentURL ? new URL(name, context.parentURL) : null;
    return next(local && existsSync(new URL(`${local}.ts`)) ? `${local}.ts` : name, context);
  },
});

/** Answers like the database before (no plan column) or after migration 0045, and records what was written. */
function fakeDb(hasPlan: boolean) {
  const writes: Array<{ table: string; rows: unknown }> = [];
  const from = (table: string) => {
    let columns = "";
    const write = (rows: unknown) => {
      writes.push({ table, rows });
      return q;
    };
    const answer = () => (columns === "plan" && !hasPlan ? { data: null, error: { code: "42703" } } : { data: { id: "p1" }, error: null });
    const q: Record<string, unknown> = {
      select: (c: string) => ((columns = c), q),
      eq: () => q,
      limit: () => q,
      single: () => q,
      insert: write,
      update: write,
      upsert: write,
      then: (done: (a: unknown) => unknown) => Promise.resolve(answer()).then(done),
    };
    return q;
  };
  return { db: { from }, writes };
}

async function save(hasPlan: boolean, plan: string, more: Record<string, string> = {}) {
  const { saveProject } = await import("../../app/admin/(app)/projects/actions.ts");
  const { db, writes } = fakeDb(hasPlan);
  Object.assign(globalThis, { testDb: db });
  const form = new FormData();
  for (const k of ["pillar_id", "progress_percent", "location", "state", "district", "participants", "start_date", "delivery_partner", "hi_title"]) form.set(k, "");
  for (const l of ["en", "hi"]) for (const f of ["summary", "body", "plan", "unknowns", "outcomes", "utilisation", "shortfall_note", "community", "measures"]) form.set(`${l}_${f}`, "");
  form.set("slug", "skills");
  form.set("status", "active");
  form.set("en_title", "Skills");
  form.set("en_plan", plan);
  for (const [k, v] of Object.entries(more)) form.set(k, v);
  const result = await saveProject(null, { status: "idle" }, form).catch((e: Error) => e.message);
  return { result, writes };
}

test("a new project's plan is saved in the same write as the rest of its text", async () => {
  const { result, writes } = await save(true, "Train, then place.");
  assert.equal(result, "redirect /admin/projects/p1?saved=1");
  assert.deepEqual(writes.map((w) => w.table), ["projects", "project_translations"]);
  assert.deepEqual((writes[1]?.rows as Array<{ plan: unknown }>)[0]?.plan, { text: "Train, then place." });
});

test("before migration 0045 a plan is refused with nothing half saved, and a project without one still saves", async () => {
  const refused = await save(false, "Train, then place.");
  assert.equal((refused.result as { status: string }).status, "error");
  assert.equal((refused.result as { field?: string }).field, "en_plan");
  assert.deepEqual(refused.writes, []);

  const plain = await save(false, "");
  assert.equal(plain.result, "redirect /admin/projects/p1?saved=1");
  assert.equal("plan" in ((plain.writes[1]?.rows as object[])[0] ?? {}), false);
});

test("a refused save names the field to correct, and saves nothing", async () => {
  for (const [field, value] of [["slug", "Not a slug"], ["progress_percent", "101"], ["en_title", ""]] as const) {
    const { result, writes } = await save(true, "", { [field]: value });
    assert.equal((result as { field?: string }).field, field);
    assert.deepEqual(writes, []);
  }
});
