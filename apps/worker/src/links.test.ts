import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { fakeDb } from "./fake-db.ts";
import { guardedFetch, isPublicAddress } from "./guarded-fetch.ts";
import { politeClient } from "./http.ts";
import { pageLinks, scanLinks, sitemapPages, verdictOf } from "./links.ts";

const servers: ReturnType<typeof createServer>[] = [];
after(() => servers.forEach((s) => s.close()));
async function serve(handler: RequestListener) {
  const s = createServer(handler);
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}
const init = () => ({ headers: {}, signal: AbortSignal.timeout(5000) });

test("only public addresses count as public", () => {
  for (const ip of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "2606:4700:4700::1111"]) assert.equal(isPublicAddress(ip), true, ip);
  for (const ip of [
    "127.0.0.1", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fe80::1", "fc00::1", "fd00:ec2::254", "ff02::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:0:1::1", "not-an-ip",
  ]) assert.equal(isPublicAddress(ip), false, ip);
});

test("private addresses are refused as a literal, through DNS and after a redirect", async () => {
  let hits = 0;
  const inside = await serve((_q, r) => (hits++, r.end("secret")));
  const port = new URL(inside).port;
  const site = await serve((q, r) => r.writeHead(302, { location: q.url === "/dns" ? `http://localhost:${port}/` : `${inside}/` }).end());
  const get = guardedFetch(site);
  for (const url of [inside, `http://localhost:${port}/`, `http://0x7f.1:${port}/`, `http://2130706433:${port}/`, `http://[::1]:${port}/`, `http://[::ffff:127.0.0.1]:${port}/`, `${site}/literal`, `${site}/dns`])
    await assert.rejects(get(url, init()), /private or local/, url);
  assert.equal(hits, 0);
});

test("our own site may be local; redirects are followed, loops and odd schemes stopped", async () => {
  const site = await serve((q, r) => {
    if (q.url === "/ok") return r.end("fine");
    if (q.url === "/odd") return r.writeHead(999).end();
    r.writeHead(302, { location: q.url === "/a" ? "/ok" : q.url === "/file" ? "file:///etc/passwd" : "/loop" }).end();
  });
  const get = guardedFetch(site);
  assert.equal(await (await get(`${site}/a`, init())).text(), "fine");
  assert.equal((await get(`${site}/odd`, init())).status, 403);
  await assert.rejects(get(`${site}/loop`, init()), /too many redirects/);
  await assert.rejects(get(`${site}/file`, init()), /not a web address/);
});

test("a scheme source may not point inside the network, whatever its address is set to", async () => {
  let hits = 0;
  const inside = await serve((_q, r) => (hits++, r.end("<rss>secret</rss>")));
  await assert.rejects(politeClient({ gapMs: 0, attempts: 1 })(`${inside}/feed`), /private or local/);
  assert.equal(hits, 0);
});

test("an answer that never stops growing is cut off", async () => {
  const site = await serve((q, r) => {
    if (q.url === "/robots.txt") return r.writeHead(404).end();
    const more = () => { while (!r.destroyed && r.write(Buffer.alloc(1 << 20, "x"))); };
    r.on("drain", more);
    more();
  });
  await assert.rejects(politeClient({ gapMs: 0, attempts: 1, timeoutMs: 5000, fetcher: guardedFetch(site) })(`${site}/endless`), /over 10 MB/);
});

test("links are read from a page once, without fragments, mail or phone links", () => {
  const html = `<a class="x" href="/en/work">A</a><a href="/en/work#top">again</a><a href="#main">skip</a><a data-href="/no">n</a>
    <A HREF='https://example.org/?a=1&amp;b=2'>B</A><a href="mailto:x@example.org">m</a><a href="tel:+911">t</a><a href="https://">bad</a><abbr href="/no">`;
  assert.deepEqual(pageLinks(html, "https://site.invalid/en"), ["https://site.invalid/en/work", "https://site.invalid/en", "https://example.org/?a=1&b=2", "https://"]);
});

test("sitemap pages are always on our own origin", () => {
  assert.deepEqual(sitemapPages("<url><loc>https://public.invalid/en</loc></url><url><loc>http://169.254.169.254/x?a=1&amp;b=2</loc></url>", "https://site.invalid"), ["https://site.invalid/en", "https://site.invalid/x?a=1&b=2"]);
});

test("a site refusing the scanner is not a broken link", () => {
  assert.deepEqual([200, 401, 403, 429, 404, 410, 500].map((s) => verdictOf(s).kind), ["ok", "refused", "refused", "refused", "broken", "broken", "broken"]);
});

test("a planted dead link is stored with its page, checked once, and cleared when fixed", async () => {
  let dead = true;
  let deadHits = 0;
  const site = await serve((q, r) => {
    if (q.url === "/robots.txt") return r.end("User-agent: *\nDisallow: /admin\n");
    if (q.url === "/sitemap.xml") return r.end("<urlset><url><loc>https://public.invalid/en</loc></url><url><loc>https://public.invalid/en/work</loc></url></urlset>");
    if (q.url === "/en" || q.url === "/en/work") return r.end(`<a href="/dead">x</a><a href="/admin">a</a><a href="/en/work">w</a>${dead ? '<a href="http://10.0.0.1/">p</a>' : ""}`);
    if (q.url === "/dead") deadHits++;
    r.writeHead(q.url === "/dead" && !dead ? 200 : 404).end();
  });
  const tables: Record<string, Record<string, unknown>[]> = { link_scan_results: [{ url: "old", found_on: "/en", checked_at: "2026-01-01T00:00:00.000Z" }] };
  const db = fakeDb(tables);

  const first = await scanLinks(db, { siteUrl: `${site}/`, gapMs: 0 });
  assert.deepEqual(first, { status: "succeeded", detail: { pages: 2, links: 5, ok: 2, broken: 2, refused: 0, robots: 1 } });
  assert.equal(deadHits, 1);
  assert.deepEqual(tables.link_scan_results!.map((r) => [String(r.url).replace(site, ""), r.found_on, r.status_code]), [
    ["/dead", "/en", 404], ["/dead", "/en/work", 404], ["http://10.0.0.1/", "/en", null], ["http://10.0.0.1/", "/en/work", null],
  ]);
  assert.match(String(tables.link_scan_results![2]!.error), /private or local/);

  dead = false;
  await scanLinks(db, { siteUrl: site, gapMs: 0 });
  assert.deepEqual(tables.link_scan_results, []);
});

test("a scan that cannot read the site fails and keeps the last results", async () => {
  const empty = await serve((q, r) => (q.url === "/sitemap.xml" ? r.end("<urlset></urlset>") : r.writeHead(404).end()));
  const tables: Record<string, Record<string, unknown>[]> = { link_scan_results: [{ url: "old", checked_at: "2026-01-01T00:00:00.000Z" }] };
  const r = await scanLinks(fakeDb(tables), { siteUrl: empty, gapMs: 0 });
  assert.deepEqual(r, { status: "failed", detail: { error: "the sitemap lists no pages" } });
  assert.equal((await scanLinks(fakeDb(tables), { siteUrl: "", gapMs: 0 })).status, "failed");
  assert.equal(tables.link_scan_results!.length, 1);
  assert.equal(tables.job_runs![0]!.status, "failed");
});
