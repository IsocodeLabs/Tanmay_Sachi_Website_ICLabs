import assert from "node:assert/strict";
import { test } from "node:test";
import { refetchPlan } from "./engine.ts";
import type { SourceRow } from "./types.ts";

const src = (id: string, adapter_key: string, over: Partial<SourceRow> = {}): SourceRow => ({
  id, name: adapter_key, base_url: "https://example.invalid", access_method: "api", licence: "none published",
  crawl_policy: null, adapter_key, is_enabled: true, last_success_at: null, ...over,
});

test("a PIB mention re-fetches the scheme's catalogue record, once per source", () => {
  const recordOf = new Map([
    ["s1", { external_id: "fx-ms-001", source_id: "ms" }],
    ["s2", { external_id: "fx-ms-002", source_id: "ms" }],
    ["s3", { external_id: "fx-ms-001", source_id: "ms" }],
    ["s4", { external_id: "fx-wep-101", source_id: "wep" }],
  ]);
  const { plan, skipped } = refetchPlan(["s1", "s2", "s3", "s4"], recordOf, [src("ms", "myscheme"), src("wep", "nitiwep")]);
  assert.deepEqual(plan.map((p) => [p.source.adapter_key, p.external_ids]), [["myscheme", ["fx-ms-001", "fx-ms-002"]], ["nitiwep", ["fx-wep-101"]]]);
  assert.deepEqual(skipped, {});
});

test("no re-fetch for unlinked schemes, switched-off, manual or signal sources", () => {
  const recordOf = new Map([
    ["off", { external_id: "a", source_id: "ms" }],
    ["manual", { external_id: "b", source_id: "wep" }],
    ["pib", { external_id: "c", source_id: "pib" }],
  ]);
  const sources = [src("ms", "myscheme", { is_enabled: false }), src("wep", "nitiwep", { access_method: "manual" }), src("pib", "pib")];
  const { plan, skipped } = refetchPlan(["unlinked", "off", "manual", "pib"], recordOf, sources);
  assert.deepEqual(plan, []);
  assert.deepEqual(Object.keys(skipped).sort(), ["myscheme", "nitiwep", "pib"]);
  assert.match(skipped.pib!, /not a catalogue/);
});
