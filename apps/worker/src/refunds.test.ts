import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeDb } from "./fake-db.ts";
import { reviewerMail } from "./mail.ts";
import { checkRefunds, WINDOW_DAYS } from "./refunds.ts";

const NOW = Date.parse("2027-01-31T01:30:00Z");
const refund = (id: string, over: object = {}) => ({ id, payment_id: `pay_${id}`, amount: 10000, status: "processed", notes: { comment: "Donor Name" }, ...over });

/** The database with these refunds already recorded. The real rules are tested in supabase/tests/0028. */
function database(known: string[] = [], typed: string[] = []) {
  const tables: Record<string, Record<string, unknown>[]> = {};
  const seen = new Set(known);
  const rpc = async (fn: string, { p_refund: r }: { p_refund: ReturnType<typeof refund> }) => {
    assert.equal(fn, "record_razorpay_refund");
    if (r.status !== "processed") return { data: "ignored", error: null };
    if (typed.includes(r.id)) return { data: "typed_in", error: null };
    if (seen.has(r.id)) return { data: "replayed", error: null };
    seen.add(r.id);
    return { data: "accepted", error: null };
  };
  return { db: Object.assign(fakeDb(tables), { rpc }) as unknown as SupabaseClient, tables, seen };
}

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
let requests: Array<{ url: URL; headers: Record<string, string> }> = [];
/** Razorpay holding these refunds, or giving this answer instead. */
function razorpay(refunds: object[], reply?: () => Response | Promise<Response>) {
  globalThis.fetch = (async (address: string, init: RequestInit) => {
    const url = new URL(address);
    requests.push({ url, headers: init.headers as Record<string, string> });
    const [skip, count] = [Number(url.searchParams.get("skip")), Number(url.searchParams.get("count"))];
    return reply ? reply() : Response.json({ entity: "collection", items: refunds.slice(skip, skip + count) });
  }) as typeof fetch;
}
beforeEach(() => {
  requests = [];
  Object.assign(process.env, { RAZORPAY_KEY_ID: "id", RAZORPAY_KEY_SECRET: "test\n" });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

test("nothing missing: recent refunds are asked for, nothing is recorded or mailed", async () => {
  razorpay([refund("r1"), refund("r2", { status: "pending" })]);
  const f = database(["r1"]);
  const result = await checkRefunds(f.db, NOW);
  assert.deepEqual(result, { status: "succeeded", detail: { recorded: [], typed_in: [], listed: 2 } });
  assert.equal(reviewerMail("refunds", result), null);
  assert.equal(requests.length, 1);
  assert.equal(requests[0]!.url.origin + requests[0]!.url.pathname, "https://api.razorpay.com/v1/refunds");
  assert.equal(requests[0]!.url.searchParams.get("from"), String(NOW / 1000 - WINDOW_DAYS * 86_400));
  assert.equal(requests[0]!.headers.Authorization, `Basic ${btoa("id:test")}`); // the line break saved with the secret is dropped
});

test("a missed refund is recorded once, and the mail and job_runs hold ids only", async () => {
  razorpay([refund("r1"), refund("r2")]);
  const f = database(["r1"]);
  const result = await checkRefunds(f.db, NOW);
  assert.deepEqual(result.detail.recorded, [{ refund: "r2", payment: "pay_r2" }]);
  assert.match(reviewerMail("refunds", result)!.text, /^1 missed Razorpay refund recorded[^]*- r2 \(payment pay_r2\)/);
  assert.equal(f.tables.job_runs![0]!.status, "succeeded");
  assert.doesNotMatch(JSON.stringify([f.tables, reviewerMail("refunds", result)]), /Donor/);
  // The next day's check sees it again.
  const next = await checkRefunds(f.db, NOW);
  assert.deepEqual(next.detail.recorded, []);
  assert.equal(reviewerMail("refunds", next), null);
});

test("the same refund listed twice in one run is recorded once", async () => {
  razorpay([refund("r1"), refund("r1")]);
  assert.equal(((await checkRefunds(database().db, NOW)).detail.recorded as unknown[]).length, 1);
});

test("every page is read", async () => {
  razorpay(Array.from({ length: 230 }, (_, i) => refund(`r${i}`)));
  const f = database();
  assert.equal((await checkRefunds(f.db, NOW)).detail.listed, 230);
  assert.equal(f.seen.size, 230);
  assert.deepEqual(requests.map((r) => r.url.searchParams.get("skip")), ["0", "100", "200"]);
});

test("a refund staff may have typed in is listed, not recorded or mailed", async () => {
  razorpay([refund("r1")]);
  const result = await checkRefunds(database([], ["r1"]).db, NOW);
  assert.deepEqual(result.detail, { recorded: [], typed_in: ["r1"], listed: 1 });
  assert.equal(reviewerMail("refunds", result), null);
});

test("a Razorpay error fails the run and is mailed, without the keys", async () => {
  const answers: Array<[() => Response | Promise<Response>, RegExp]> = [
    [() => Response.json({ error: { description: "secret text" } }, { status: 401 }), /HTTP 401/],
    [() => Response.json({ entity: "collection" }), /without a list/],
    [() => Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } })), /could not be reached: ENOTFOUND/],
  ];
  for (const [reply, why] of answers) {
    razorpay([], reply);
    const f = database();
    const result = await checkRefunds(f.db, NOW);
    assert.equal(result.status, "failed");
    assert.match(String(result.detail.error), why);
    assert.equal(f.tables.job_runs![0]!.status, "failed");
    assert.match(reviewerMail("refunds", result)!.text, why);
    assert.doesNotMatch(JSON.stringify(result), /secret text|Basic/);
  }
});

test("refunds recorded before a later page fails are still in the mail", async () => {
  let page = 0;
  razorpay([], () => (page++ ? new Response(null, { status: 500 }) : Response.json({ items: Array.from({ length: 100 }, (_, i) => refund(`r${i}`)) })));
  const mail = reviewerMail("refunds", await checkRefunds(database().db, NOW))!;
  assert.equal(mail.subject, "Razorpay refund check failed");
  assert.match(mail.text, /- r99 /);
});

test("without either key the run is skipped: Razorpay is not called and nobody is mailed", async () => {
  razorpay([refund("r1")]);
  for (const name of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]) {
    const kept = process.env[name];
    delete process.env[name];
    const f = database();
    const result = await checkRefunds(f.db, NOW);
    assert.equal(result.status, "skipped");
    assert.equal(f.tables.job_runs![0]!.status, "skipped");
    assert.equal(reviewerMail("refunds", result), null);
    process.env[name] = kept;
  }
  assert.equal(requests.length, 0);
});
