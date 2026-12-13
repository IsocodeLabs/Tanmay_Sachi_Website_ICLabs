import assert from "node:assert/strict";
import { test } from "node:test";
import { redirectTarget, storedRedirect } from "./redirects.ts";

const SITE = "https://site.example";
const rules = (...list: [string, string, number?][]) => new Map(list.map(([from_path, to_path, status_code = 308]) => [from_path, { from_path, to_path, status_code }]));
const go = (map: ReturnType<typeof rules>, path: string) => redirectTarget(map, SITE + path)?.url.replace(SITE, "") ?? null;

test("a redirect covers the bare address and every language, in one hop", () => {
  const map = rules(["/old", "/work"], ["/home", "/"]);
  assert.equal(go(map, "/old"), "/en/work");
  assert.equal(go(map, "/en/old"), "/en/work");
  assert.equal(go(map, "/hi/old"), "/hi/work");
  assert.equal(go(map, "/hi/home"), "/hi");
  assert.equal(go(map, "/old/more"), null);
  assert.equal(go(map, "/older"), null);
  assert.equal(go(map, "/en"), null);
});

test("a target keeps its own language, and a file gets none", () => {
  const map = rules(["/a", "/hi/about"], ["/b", "/brand/logo.svg"]);
  assert.equal(go(map, "/en/a"), "/hi/about");
  assert.equal(go(map, "/b"), "/brand/logo.svg");
});

test("the query string is carried over without overriding the target's own", () => {
  const map = rules(["/a", "/search?q=loan#top"]);
  assert.equal(go(map, "/a?utm_source=x&utm_source=y&q=other"), "/en/search?q=loan&utm_source=x&utm_source=y#top");
});

test("an outside target is used as it is and is not told the visitor's query", () => {
  const map = rules(["/a", "https://other.example/page?x=1", 302]);
  assert.deepEqual(redirectTarget(map, `${SITE}/hi/a?token=secret`), { url: "https://other.example/page?x=1", status: 302 });
});

test("a stored target that would leave the site is ignored", () => {
  for (const to of ["//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "http://evil.example"]) {
    assert.equal(go(rules(["/a", to]), "/a"), null, to);
  }
});

test("addresses are stored without the site, the language or a trailing slash", () => {
  assert.deepEqual(storedRedirect(" /en/old-page/ ", "/work", SITE), { from_path: "/old-page", to_path: "/work" });
  assert.deepEqual(storedRedirect("https://site.example/hi/old", "https://site.example/hi/about?x=1", SITE), { from_path: "/old", to_path: "/hi/about?x=1" });
  assert.deepEqual(storedRedirect("/ऋण", "https://Other.example", SITE), { from_path: "/%E0%A4%8B%E0%A4%A3", to_path: "https://other.example/" });
  assert.equal(storedRedirect("/x/../old", "/a", SITE).from_path, "/old");
  assert.equal(storedRedirect("/en", "/a", SITE).from_path, "/");
});

test("what the database must refuse reaches it unchanged", () => {
  for (const to of ["//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "evil", ""]) {
    assert.equal(storedRedirect("/a", to, SITE).to_path, to);
  }
  assert.equal(storedRedirect("/a?id=1", "/b", SITE).from_path, "/a?id=1");
});
