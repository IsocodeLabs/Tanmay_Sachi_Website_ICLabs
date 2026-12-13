import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeDb } from "./fake-db.ts";
import { drainRefreshQueue } from "./refresh.ts";

const queue = () => ["/en/schemes", "/bad", "/en/schemes", "/hi/schemes"].map((path, i): Record<string, unknown> => ({ id: String(i), path, processed_at: null }));
const done = (rows: Record<string, unknown>[]) => rows.map((r) => r.processed_at !== null);

test("queued paths are posted once each and marked done only on success", async () => {
  const cache_refresh_queue = queue();
  const calls: string[] = [];
  const fetchFn = (async (url: URL, init: RequestInit) => {
    const { path } = JSON.parse(String(init.body));
    assert.equal(url.href, "https://site.invalid/api/revalidate");
    assert.equal((init.headers as Record<string, string>)["x-revalidate-secret"], "s");
    calls.push(path);
    return new Response(null, { status: path === "/bad" ? 400 : 200 });
  }) as unknown as typeof fetch;
  const out = await drainRefreshQueue(fakeDb({ cache_refresh_queue }), { siteUrl: "https://site.invalid/", secret: "s", fetchFn });
  assert.deepEqual(out, { refreshed: 2, failed: 1, queued: 3 });
  assert.deepEqual(calls, ["/en/schemes", "/bad", "/hi/schemes"]);
  assert.deepEqual(done(cache_refresh_queue), [true, false, true, true]);
});

test("a wrong secret or a site that is down stops the drain and leaves every row queued", async () => {
  for (const fetchFn of [async () => new Response(null, { status: 401 }), async () => Promise.reject(new TypeError("down"))]) {
    const cache_refresh_queue = queue();
    const out = await drainRefreshQueue(fakeDb({ cache_refresh_queue }), { siteUrl: "https://site.invalid", secret: "s", fetchFn: fetchFn as typeof fetch });
    assert.deepEqual(out, { refreshed: 0, failed: 1, queued: 3 });
    assert.ok(!done(cache_refresh_queue).includes(true));
  }
});

test("without a site address or secret the queue is left alone", async () => {
  assert.ok("skipped" in (await drainRefreshQueue(fakeDb({}), { siteUrl: "https://site.invalid", secret: "" })));
});
