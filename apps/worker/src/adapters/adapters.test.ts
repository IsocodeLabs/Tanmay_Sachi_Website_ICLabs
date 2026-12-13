import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { allowedByRobots, robotsDisallows } from "../http.ts";
import type { SourceRow } from "../types.ts";
import { skipReason } from "./index.ts";
import { myscheme } from "./myscheme.ts";
import { nitiwep } from "./nitiwep.ts";
import { pib } from "./pib.ts";

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), "utf8");
const meta = { source_name: "Fixture source", licence: "none published", fetched_at: "2026-12-03T00:00:00.000Z" };

test("myScheme fixture normalises to scheme fields and reports the broken record", () => {
  const { records, errors } = myscheme.parse(fixture("myscheme.json"), meta);
  assert.equal(records.length, 2);
  assert.deepEqual(errors, ["item 2: missing name"]);
  const [a, b] = records;
  assert.equal(a!.slug, "example-women-enterprise-loan");
  assert.equal(a!.state, "central");
  assert.equal(a!.category, "Business & Entrepreneurship");
  assert.equal((a!.fields as { description: string }).description, "Collateral-free loans for small enterprises run by women.");
  assert.equal(a!.licence, "none published");
  assert.equal(b!.slug, "example-girl-child-savings-plan");
  assert.equal(b!.state, "IN-MH");
});

test("NITI WEP fixture normalises", () => {
  const { records, errors } = nitiwep.parse(fixture("nitiwep.json"), meta);
  assert.deepEqual(errors, []);
  assert.deepEqual(records.map((r) => [r.external_id, r.state]), [["fx-wep-101", "central"], ["fx-wep-102", "IN-TN"]]);
});

test("PIB RSS fixture: CDATA, entities, missing guid and bad dates", () => {
  const { records, errors } = pib.parse(fixture("pib.xml"), meta);
  assert.equal(errors.length, 1);
  assert.equal(records[0]!.title, "Changes announced to the Example Women Enterprise Loan");
  assert.equal(records[0]!.published_at, "2026-12-01T05:00:00.000Z");
  assert.equal(records[1]!.title, "Minister visits a port & reviews works");
  assert.equal(records[1]!.external_id, "https://example.invalid/release?id=1002&lang=1");
  assert.equal(records[1]!.published_at, null);
});

test("PIB's real feed (trimmed) parses: no dates or guids, so the link is the id", () => {
  const { records, errors } = pib.parse(fixture("pib-live.xml"), meta);
  assert.deepEqual(errors, []);
  assert.equal(records.length, 3);
  for (const r of records) {
    assert.match(r.url, /^https:\/\/pib\.gov\.in\/PressRelease\w+\.aspx\?PRID=\d+$/);
    assert.deepEqual([r.external_id, r.published_at], [r.url, null]);
  }
});

test("PIB's error page, sent with status 200, fails instead of reading as no news", () => {
  assert.throws(() => pib.parse("<!DOCTYPE html><html><head><title>Untitled Page</title></head><body>Sorry</body></html>", meta), /did not return an RSS feed \(page title: "Untitled Page"\)/);
  assert.throws(() => pib.parse("", meta), /page title: "none"/);
});

test("sources are skipped when off, manual, disallowed or unknown", () => {
  const s: SourceRow = {
    id: "1", name: "x", base_url: "https://example.invalid", access_method: "api", licence: "none published",
    crawl_policy: null, adapter_key: "pib", is_enabled: true, last_success_at: null,
  };
  assert.equal(skipReason(s), null);
  assert.match(skipReason({ ...s, is_enabled: false })!, /switched off/);
  assert.match(skipReason({ ...s, access_method: "manual" })!, /manual/);
  assert.match(skipReason({ ...s, crawl_policy: "robots.txt disallows /" })!, /crawl policy/);
  assert.match(skipReason({ ...s, adapter_key: "other" })!, /no adapter/);
});

test("robots.txt rules for every agent are honoured", () => {
  const rules = robotsDisallows("User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /private # note\nDisallow:\n");
  assert.deepEqual(rules, ["/private"]);
  assert.equal(allowedByRobots(rules, new URL("https://example.invalid/private/x")), false);
  assert.equal(allowedByRobots(rules, new URL("https://example.invalid/public")), true);
});
