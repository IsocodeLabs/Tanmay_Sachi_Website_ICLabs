import assert from "node:assert/strict";
import { test } from "node:test";
import { diffScheme, hashOf } from "./diff.ts";
import type { NormalisedScheme } from "./types.ts";

const rec: NormalisedScheme = {
  external_id: "x1",
  slug: "example",
  title: "Example scheme",
  status: "open",
  state: "central",
  category: "Finance",
  fields: { description: "Loans.", tags: ["Women"] },
  source_name: "Source",
  source_url: "https://example.invalid/a",
  licence: "none published",
  fetched_at: "2026-12-03T00:00:00.000Z",
};
const { external_id: _e, slug: _s, fetched_at: _f, ...storedFields } = rec;
const stored = { id: "s1", ...storedFields };

test("a record with no scheme is proposed as new, in scheme field names", () => {
  const d = diffScheme(rec, null, null)!;
  assert.equal(d.kind, "new");
  assert.equal(d.proposed.slug, "example");
  assert.equal(d.proposed.fetched_at, rec.fetched_at);
  assert.ok(!("external_id" in d.proposed));
});

test("nothing to review when content matches, whatever the key order or fetch time", () => {
  const same = { ...rec, fetched_at: "2027-01-01T00:00:00.000Z", fields: { tags: ["Women"], description: "Loans." } };
  assert.equal(diffScheme(same, stored, rec), null);
  assert.equal(hashOf(same), hashOf(rec));
});

test("a source change proposes only the changed fields", () => {
  const next = { ...rec, title: "Example scheme (revised)" };
  const d = diffScheme(next, stored, rec)!;
  assert.equal(d.kind, "changed");
  assert.deepEqual(Object.keys(d.proposed).sort(), ["fetched_at", "title"]);
  assert.equal(d.fields.title?.current, "Example scheme");
});

test("the source's own wording is compared but never proposed for publication", () => {
  const was = { ...rec, source_text: "Loans up to 1 lakh." };
  assert.ok(!("source_text" in diffScheme(was, null, null)!.proposed));
  assert.equal(diffScheme(was, stored, was), null);
  const d = diffScheme({ ...was, source_text: "Loans up to 2 lakh." }, stored, was)!;
  assert.deepEqual([d.kind, Object.keys(d.proposed)], ["changed", ["fetched_at"]]);
  assert.deepEqual(d.fields.source_text, { previous_source: "Loans up to 1 lakh.", current: null, proposed: "Loans up to 2 lakh." });
});

test("a staff edit the source did not touch is left alone", () => {
  const edited = { ...stored, category: "Business" };
  assert.equal(diffScheme(rec, edited, rec), null);
});

test("staff and source both changing a field is a conflict", () => {
  const edited = { ...stored, category: "Business" };
  const d = diffScheme({ ...rec, category: "Credit" }, edited, rec)!;
  assert.equal(d.kind, "conflict");
  assert.deepEqual(d.fields.category, { previous_source: "Finance", current: "Business", proposed: "Credit" });
});

test("without a previous source version every difference is proposed", () => {
  const d = diffScheme(rec, { ...stored, licence: "GODL-India" }, null)!;
  assert.equal(d.kind, "changed");
  assert.equal(d.proposed.licence, "none published");
});
