import assert from "node:assert/strict";
import { test } from "node:test";
import { isDrawable, isIndexable, mergeSeo, ownPath, pagesFromRows, robotsFor, sitemapEntries } from "./seo.ts";

test("only ROBOTS_MODE=index is indexable", () => {
  assert.equal(isIndexable("index"), true);
  for (const mode of ["noindex", "", undefined, "INDEX"]) assert.equal(isIndexable(mode), false, String(mode));
});

test("robots: noindex disallows everything, index allows all but the admin", () => {
  assert.deepEqual(robotsFor("noindex", "https://x.org"), {
    rules: { userAgent: "*", disallow: "/" },
    sitemap: "https://x.org/sitemap.xml",
  });
  assert.deepEqual(robotsFor("index", "https://x.org").rules, { userAgent: "*", allow: "/", disallow: "/admin" });
});

test("sitemap lists each published locale with its siblings as alternates, minus noindex pages", () => {
  const pages = [
    { path: "/", locales: ["en", "hi"] },
    { path: "/work", locales: ["en"] },
  ];
  assert.deepEqual(sitemapEntries("https://x.org", pages, new Set(["hi:/"])), [
    { url: "https://x.org/en", alternates: { languages: { en: "https://x.org/en" } } },
    { url: "https://x.org/en/work", alternates: { languages: { en: "https://x.org/en/work" } } },
  ]);
  const both = sitemapEntries("https://x.org", [{ path: "/about", locales: ["en", "hi"] }]);
  assert.deepEqual(both[1], {
    url: "https://x.org/hi/about",
    alternates: { languages: { en: "https://x.org/en/about", hi: "https://x.org/hi/about" } },
  });
});

test("view rows group by slug and drop locales that are not published", () => {
  const rows = [
    { slug: "a", locale: "en" },
    { slug: "a", locale: "hi" },
    { slug: "b", locale: "hi" },
  ];
  assert.deepEqual(pagesFromRows("/projects", rows, ["en"]), [{ path: "/projects/a", locales: ["en"] }]);
  assert.deepEqual(pagesFromRows("/projects", rows, ["en", "hi"]), [
    { path: "/projects/a", locales: ["en", "hi"] },
    { path: "/projects/b", locales: ["hi"] },
  ]);
});

const site = { indexable: true, siteName: "Site" };
const none = { title: null, description: null, noindex: false, canonical_path: null };

test("staff's fields win over the defaults, and clearing them restores the defaults", () => {
  const defaults = { title: "About", description: "Who we are" };
  const set = mergeSeo({ title: "Custom", description: "Typed", noindex: true, canonical_path: "/en/work" }, defaults, site);
  assert.deepEqual(set, {
    title: { absolute: "Custom" },
    description: "Typed",
    robots: { index: false, follow: true },
    alternates: { canonical: "/en/work" },
    openGraph: { type: "website", siteName: "Site", url: "/en/work" },
  });
  const plain = { title: "About", description: "Who we are", alternates: { canonical: "./" }, openGraph: { type: "website", siteName: "Site", url: "./" } };
  assert.deepEqual(mergeSeo(null, defaults, site), plain);
  assert.deepEqual(mergeSeo(none, defaults, site), plain);
});

test("metadata never opens a closed site, and leaves out what it has no value for", () => {
  // No robots key: the layout's ROBOTS_MODE rule stands.
  assert.equal("robots" in mergeSeo(none, {}, { ...site, indexable: false }), false);
  assert.deepEqual(mergeSeo({ ...none, noindex: true }, {}, { ...site, indexable: false }).robots, { index: false, follow: false });
  // An undefined title or description would erase the layout's.
  const keys = Object.keys(mergeSeo(null, { title: undefined, description: null }, site));
  assert.deepEqual(keys, ["alternates", "openGraph"]);
});

test("a canonical override is a page of this site only", () => {
  for (const [input, path] of [["/en/work", "/en/work"], ["https://x.org/hi/schemes/a-b/", "/hi/schemes/a-b"], ["/en/", "/en"]]) {
    assert.equal(ownPath(input!, "https://x.org"), path);
  }
  for (const bad of ["https://evil.org/en", "//evil.org/en", "http://x.org/en", "https://x.org@evil.org/en", "/work", "/english", "/en/a?x=1", "/en/a#b", "/admin", "javascript:alert(1)", "http://"]) {
    assert.equal(ownPath(bad, "https://x.org"), null, bad);
  }
});

test("only titles the share image's fonts can draw are drawn", () => {
  assert.equal(isDrawable("Loans up to ₹10 lakh – a women’s “first” guide"), true);
  for (const title of ["महिला उद्यम निधि", "Mudra मुद्रा", "Go 🚀", ""]) assert.equal(isDrawable(title), false, title);
});
