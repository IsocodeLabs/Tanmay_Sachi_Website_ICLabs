import assert from "node:assert/strict";
import { test } from "node:test";
import { isIndexable, pagesFromRows, robotsFor, sitemapEntries } from "./seo.ts";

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
