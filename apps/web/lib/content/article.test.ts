import assert from "node:assert/strict";
import { test } from "node:test";
import { articleBlocks, parseSources, sourcesToText } from "./article.ts";

test("headings in the body become the contents list, in order, with anchors", () => {
  const blocks = articleBlocks("Intro line.\n\n## 1. Say what the business is\n\nBody.\n  \n##Not a heading\n\n## Before you go\n\n");
  assert.deepEqual(blocks, [
    { heading: false, text: "Intro line." },
    { heading: true, text: "1. Say what the business is", id: "s1" },
    { heading: false, text: "Body." },
    { heading: false, text: "##Not a heading" },
    { heading: true, text: "Before you go", id: "s2" },
  ]);
  assert.deepEqual(articleBlocks("No headings at all.").filter((b) => b.heading), []);
  assert.deepEqual(articleBlocks(""), []);
});

test("source lines parse to {title, url, date} and report the first bad line", () => {
  const text = "Mudra | https://www.mudra.org.in | 2026-08-14\n\n  KVIC portal | http://kviconline.gov.in  ";
  const parsed = parseSources(text);
  assert.deepEqual(parsed, {
    sources: [
      { title: "Mudra", url: "https://www.mudra.org.in", date: "2026-08-14" },
      { title: "KVIC portal", url: "http://kviconline.gov.in" },
    ],
  });
  assert.equal(sourcesToText("sources" in parsed ? parsed.sources : []), "Mudra | https://www.mudra.org.in | 2026-08-14\nKVIC portal | http://kviconline.gov.in");
  assert.deepEqual(parseSources(""), { sources: [] });
  assert.match((parseSources("ok | https://a.example\nno link") as { error: string }).error, /line 2.*web address/);
  assert.match((parseSources("x | javascript:alert(1)") as { error: string }).error, /web address/);
  assert.match((parseSources("x | https://a.example | 14 Aug 2026") as { error: string }).error, /YYYY-MM-DD/);
  assert.match((parseSources("x | https://a.example | 2026-13-40") as { error: string }).error, /YYYY-MM-DD/);
  assert.match((parseSources("a | b | https://a.example | 2026-01-01") as { error: string }).error, /title \| web address/);
  assert.match((parseSources(" | https://a.example") as { error: string }).error, /line 1/);
});

test("contents work with Windows line breaks and Hindi headings; a bare ## is a paragraph", () => {
  const blocks = articleBlocks("Intro.\r\n\r\n## पहला कदम\r\n\r\nBody.\r\n\r\n##   \r\n\r\n## Second");
  assert.deepEqual(blocks.filter((b) => b.heading), [
    { heading: true, text: "पहला कदम", id: "s1" },
    { heading: true, text: "Second", id: "s2" },
  ]);
  assert.deepEqual(blocks.find((b) => b.text === "##"), { heading: false, text: "##" });
});
