import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeDb } from "./fake-db.ts";
import { trackRanks } from "./ranks.ts";

/*
 * No request leaves this file. The answers follow DataForSEO's documented ones, cut to the fields it
 * always sends (docs.dataforseo.com, task_post and task_get/regular of Google Organic, read 2026-12-21).
 */
const envelope = (task: object, over: object = {}) => ({ version: "0.1.20200129", status_code: 20000, status_message: "Ok.", time: "0.0818 sec.", cost: 0, tasks_count: 1, tasks_error: 0, tasks: [task], ...over });
const created = (id: string, cost = 0.0018) => envelope({ id, status_code: 20100, status_message: "Task Created.", time: "0.0038 sec.", cost, result_count: 0, result: null });
const queued = (id: string) => envelope({ id, status_code: 40602, status_message: "Task In Queue.", cost: 0, result_count: 0, result: null });
const item = (type: string, rank_group: number, rank_absolute: number, url: string | null) => ({ type, rank_group, rank_absolute, page: 1, domain: url && new URL(url).hostname, title: "Title", description: null, url, breadcrumb: null });
const results = (id: string, items: object[]) =>
  envelope({
    id, status_code: 20000, status_message: "Ok.", time: "0.0952 sec.", cost: 0, result_count: 1,
    result: [{ keyword: "k", type: "organic", se_domain: "google.co.in", location_code: 2356, language_code: "en", datetime: "2026-12-21 12:57:46 +00:00", spell: null, item_types: ["organic", "paid"], pages_count: 3, items_count: items.length, items }],
  });
const PAGE = [
  item("paid", 1, 1, "https://site.example/advert"),
  item("featured_snippet", 1, 2, "https://site.example/snippet"),
  item("organic", 1, 3, "https://notsite.example/"),
  item("organic", 2, 4, "https://www.site.example/en/schemes"),
  item("organic", 3, 5, "https://site.example/en"),
];

type Row = Record<string, any>;
/** The database, with the insert rule of 0044 reduced to a number of lookups the limit has room for. The real rule is tested in supabase/tests/0034. */
function database(words: string[], { enabled = true, room = 99, over = {} as Record<string, Row[]>, unique = {} as Record<string, string[]> } = {}) {
  const tables: Record<string, Row[]> = {
    feature_flags: [{ key: "rank_tracking", enabled }],
    rank_keywords: words.map((w, i) => ({ id: `k${i}`, keyword: w, locale: "en", is_active: true })),
    rank_lookups: [],
    job_runs: [],
    ...over,
  };
  const db = fakeDb(tables, { rank_lookups: ["keyword_id"], ...unique });
  const from = (name: string) => {
    const q = db.from(name) as any;
    if (name !== "rank_lookups") return q;
    const insert = q.insert;
    q.insert = (row: Row) => {
      const again = tables.rank_lookups!.some((l) => l.keyword_id === row.keyword_id);
      if (!again && room-- <= 0) return { select: () => ({ single: async () => ({ data: null, error: { code: "TM044", message: "The monthly spending limit is reached." } }) }) };
      return insert({ status: "requested", ...row });
    };
    return q;
  };
  return { db: { from } as unknown as SupabaseClient, tables };
}

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
let posts: Array<{ url: string; body: Row; auth: string }> = [];
let gets: string[] = [];
type Reply = (id: string, n: number) => object | Response;
/** DataForSEO, answering the nth post and the nth collection of a task. */
function provider({ post = (id) => created(id), get = (id) => results(id, PAGE) }: { post?: Reply; get?: Reply } = {}) {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const isPost = init.method === "POST";
    const id = isPost ? `task-${posts.length}` : url.split("/").pop()!;
    if (isPost) posts.push({ url, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).Authorization! });
    else gets.push(id);
    const answer = isPost ? post(id, posts.length) : get(id, gets.filter((g) => g === id).length);
    return answer instanceof Response ? answer : Response.json(answer);
  }) as typeof fetch;
}
const fast = { pollMs: 1, waitMs: 500 };
beforeEach(() => {
  [posts, gets] = [[], []];
  Object.assign(process.env, { DATAFORSEO_LOGIN: "login", DATAFORSEO_PASSWORD: "test\n", SITE_URL: "https://site.example" });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

test("asks for each keyword once and stores the first organic result on our own address", async () => {
  provider();
  const f = database(["women loan", "50% + more"]);
  const result = await trackRanks(f.db, fast);
  assert.deepEqual(result, { status: "succeeded", detail: { asked: 2, answered: 2, refused: [], failed: [] } });
  assert.equal(posts[0]!.url, "https://api.dataforseo.com/v3/serp/google/organic/task_post");
  assert.equal(posts[0]!.auth, `Basic ${btoa("login:test")}`); // the line break saved with the secret is dropped
  // The parameters that decide the price, one keyword per request.
  assert.deepEqual(posts[0]!.body, [{ keyword: "women loan", location_code: 2356, language_code: "en", device: "mobile", depth: 30, resolve_poisoned_results: false }]);
  assert.equal(posts[1]!.body[0].keyword, "50%25 %2B more");
  const [row] = f.tables.rank_lookups!;
  assert.equal(row!.status, "done");
  assert.equal(row!.cost_usd, 0.0018);
  assert.equal(row!.position, 2); // adverts, snippets and an address that only ends like ours do not count
  assert.equal(row!.url, "https://www.site.example/en/schemes");
  assert.equal(row!.checked_at, "2026-12-21T12:57:46.000Z");
  assert.equal(f.tables.job_runs![0]!.status, "succeeded");
});

test("a repeated run in the same week pays for nothing", async () => {
  provider();
  const f = database(["a1", "b1"]);
  await trackRanks(f.db, fast);
  const again = await trackRanks(f.db, fast);
  assert.equal(posts.length, 2);
  assert.deepEqual(again, { status: "succeeded", detail: { asked: 0, answered: 0, refused: [], failed: [] } });
});

test("not found, and no results at all, are answers without a position", async () => {
  provider({ get: (id) => (id === "task-0" ? results(id, PAGE.slice(0, 3)) : envelope({ id, status_code: 40102, status_message: "No Search Results.", cost: 0, result: null })) });
  const f = database(["a1", "b1"]);
  assert.equal((await trackRanks(f.db, fast)).detail.answered, 2);
  for (const l of f.tables.rank_lookups!) assert.deepEqual([l.status, l.position, l.url, typeof l.checked_at], ["done", null, null, "string"]);
});

test("a task still in the queue is asked after again, and left for the next run when time is up", async () => {
  provider({ get: (id, n) => (n < 3 ? queued(id) : results(id, PAGE)) });
  assert.equal((await trackRanks(database(["a1"]).db, fast)).detail.answered, 1);
  assert.equal(gets.length, 3);

  provider({ get: queued });
  const f = database(["a1"]);
  const late = await trackRanks(f.db, { pollMs: 1, waitMs: 0 });
  assert.equal(late.status, "succeeded");
  assert.equal(late.detail.waiting, 1);
  provider();
  posts = [];
  assert.equal((await trackRanks(f.db, fast)).detail.answered, 1);
  assert.equal(posts.length, 0);
});

test("a problem while collecting does not lose or repeat what was paid for", async () => {
  provider({ get: (id, n) => (n === 1 ? new Response("bad gateway", { status: 502 }) : results(id, PAGE)) });
  assert.equal((await trackRanks(database(["a1"]).db, fast)).status, "succeeded");
  provider({ get: () => new Response(null, { status: 500 }) });
  const f = database(["a1"]);
  const result = await trackRanks(f.db, { pollMs: 1, waitMs: 0 });
  assert.equal(result.status, "failed");
  assert.equal(f.tables.rank_lookups![0]!.status, "requested"); // the next run collects it
});

test("a request nobody can judge stays counted, is not repeated, and stops the run", async () => {
  const unclear: Reply[] = [
    () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "UND_ERR_SOCKET" } }); },
    () => new Response("<html>", { status: 502 }),
    () => new Response("not json"),
    () => envelope({}, { status_code: 50000, status_message: "Internal Error.", tasks: null }),
    () => envelope({ id: "x", status_code: 40501, status_message: "Invalid Field.", cost: 0.0018 }), // refused, yet charged
  ];
  for (const second of unclear) {
    posts = [];
    provider({ post: (id, n) => (n === 2 ? second(id, n) : created(id)) });
    const f = database(["a1", "b1", "c1"]);
    const result = await trackRanks(f.db, fast);
    assert.equal(result.status, "failed");
    assert.match(String(result.detail.error), /"b1".*counts as spent/);
    assert.equal(posts.length, 2);
    // The first one, already paid for, is still collected.
    assert.deepEqual(f.tables.rank_lookups!.map((l) => l.status), ["done", "failed"]);
    assert.equal(f.tables.rank_lookups![1]!.cost_usd, undefined); // no known cost: 0044 counts the expected price
    provider();
    posts = [];
    assert.equal((await trackRanks(f.db, fast)).status, "succeeded");
    assert.deepEqual(posts.map((p) => p.body[0].keyword), ["c1"]);
  }
});

test("a refused keyword costs nothing, gives its place back and does not stop the others", async () => {
  provider({ post: (id, n) => (n === 1 ? envelope({ id, status_code: 40501, status_message: "Invalid Field: 'keyword'.", cost: 0, result: null }) : created(id)) });
  const f = database(["bad", "good"]);
  const result = await trackRanks(f.db, fast);
  assert.equal(result.status, "succeeded");
  assert.deepEqual(result.detail.refused, [{ keyword: "bad", error: "Invalid Field: 'keyword'." }]);
  assert.deepEqual(f.tables.rank_lookups!.map((l) => l.keyword_id), ["k1"]);
});

test("a refused account stops the run at once, costs nothing, and shows no password", async () => {
  const refusals: Reply[] = [
    () => Response.json(envelope({}, { status_code: 40100, status_message: "You are not authorized to access this resource.", tasks: null }), { status: 401 }),
    () => new Response(null, { status: 402 }),
    (id) => envelope({ id, status_code: 40210, status_message: "Insufficient Funds.", cost: 0, result: null }),
  ];
  for (const post of refusals) {
    posts = [];
    provider({ post });
    const f = database(["a1", "b1"]);
    const result = await trackRanks(f.db, fast);
    assert.equal(result.status, "failed");
    assert.match(String(result.detail.error), /refused the account/);
    assert.equal(posts.length, 1);
    assert.deepEqual(f.tables.rank_lookups, []);
    assert.doesNotMatch(JSON.stringify(f.tables), /Basic|test\\n/);
  }
});

test("a paid task that fails at the provider is reported and not paid for again", async () => {
  provider({ get: (id) => envelope({ id, status_code: 40103, status_message: "Task execution failed, please try to resubmit the task.", cost: 0, result: null }) });
  const f = database(["a1"]);
  const result = await trackRanks(f.db, fast);
  assert.equal((result.detail.failed as Row[])[0]!.keyword, "a1");
  assert.equal(f.tables.rank_lookups![0]!.cost_usd, 0.0018);
  await trackRanks(f.db, fast);
  assert.equal(posts.length, 1);
});

test("the limit is asked before each request", async () => {
  provider();
  const f = database(["a1", "b1", "c1"], { room: 2 });
  const result = await trackRanks(f.db, fast);
  assert.equal(posts.length, 2);
  assert.deepEqual([result.status, result.detail.asked, result.detail.reason], ["succeeded", 2, "The monthly spending limit is reached."]);
  assert.equal((await trackRanks(database(["a1"], { room: 0 }).db, fast)).status, "skipped");
});

test("switched off, or without the account's variables, nothing is requested and nothing fails", async () => {
  provider();
  // The last one has no 0044 yet: no switch, no tables.
  const off = [database(["a1"], { enabled: false }), database([], { over: { feature_flags: [] } })];
  for (const f of off) {
    const result = await trackRanks(f.db, fast);
    assert.equal(result.status, "skipped");
    assert.match(String(result.detail.reason), /switched off/);
  }
  for (const name of ["DATAFORSEO_LOGIN", "DATAFORSEO_PASSWORD", "SITE_URL"]) {
    const kept = process.env[name];
    delete process.env[name];
    const f = database(["a1"]);
    const result = await trackRanks(f.db, fast);
    assert.equal(result.status, "skipped");
    assert.match(String(result.detail.reason), new RegExp(name));
    assert.equal(f.tables.job_runs![0]!.status, "skipped");
    process.env[name] = kept;
  }
  const none = database(["a1"]);
  none.tables.rank_keywords![0]!.is_active = false;
  assert.equal((await trackRanks(none.db, fast)).detail.reason, "No keyword is followed.");
  assert.equal(posts.length + gets.length, 0);
});

test("a second run at the same time is refused; one that was cut off long ago is closed", async () => {
  provider();
  const running = (started_at: string) => ({ over: { job_runs: [{ id: "r", job: "ranks", status: "running", started_at }] }, unique: { job_runs: ["job"] } });
  const f = database(["a1"], running(new Date().toISOString()));
  assert.deepEqual(await trackRanks(f.db, fast), { status: "skipped", detail: { reason: "another ranks run has not finished" } });
  assert.equal(posts.length, 0);
  assert.equal(f.tables.job_runs![0]!.status, "running");

  const old = database(["a1"], { ...running("2026-01-01T00:00:00Z"), unique: {} });
  assert.equal((await trackRanks(old.db, fast)).status, "succeeded");
  assert.equal(old.tables.job_runs![0]!.status, "failed");
});
