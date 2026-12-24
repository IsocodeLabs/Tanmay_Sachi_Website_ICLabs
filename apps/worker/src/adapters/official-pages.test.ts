import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { CatalogueAdapter, FetchContext, SourceRow } from "../types.ts";
import { mudra, nbcfdc, wcd } from "./official-pages.ts";

const meta = { source_name: "Fixture source", licence: "permission needed", fetched_at: "2026-12-24T00:00:00.000Z" };
const ctx: FetchContext = {
  source: {} as SourceRow,
  fixtures: true,
  fetchText: async () => assert.fail("fixture mode must not use the network"),
  readFixture: (name) => readFile(new URL(`../../fixtures/${name}`, import.meta.url), "utf8"),
};
const read = async (adapter: CatalogueAdapter, change = (html: string) => html) =>
  adapter.parse(await adapter.fetch({ ...ctx, readFixture: async (name) => change(await ctx.readFixture(name)) }), meta).records;

const EXPECTED: [CatalogueAdapter, string, [title: string, text: RegExp][]][] = [
  [wcd, "Ministry of Women and Child Development", [
    ["Mission Shakti", /^Brief Mission Shakti is described here .* page & says .* 1\.50 MB \[https:\/\/wcd\.gov\.in\/documents\/uploaded\/1700000001_sampleAAAA\.pdf\] View FAQs .* Key Links \[https:\/\/portal\.example\.invalid\/\] Sample portal$/],
    ["Mission Vatsalya", /^Brief Mission Vatsalya is described here .*1700000002_sampleBBBB\.pdf\] View .* Sample portal$/],
    ["Mission Saksham Anganwadi & POSHAN 2.0", /^Brief Mission Saksham Anganwadi and Poshan 2\.0 is described here .*sample%20guidelines%20file\.pdf\] View .* Sample portal$/],
  ]],
  [nbcfdc, "Ministry of Social Justice and Empowerment", [
    ["NBCFDC Individual Loan Scheme", /^Individual Loan Scheme National Backward Classes Finance & Development.*Rs\. 25\.00 Lakh \(per beneficiary\).*15%$/],
    ["NBCFDC Group Loan Scheme", /^Group Loan Scheme .*Maximum number of persons in one SHG 20$/],
  ]],
  [mudra, "Ministry of Finance", [
    ["Pradhan Mantri MUDRA Yojana", /^Pradhan Mantri MUDRA Yojana \(PMMY\) .*Shishu : sample size up to 11,000\/-.*women a sample discount\. Purpose of MUDRA loan .* sample workshop\.$/],
  ]],
];

for (const [adapter, ministry, pages] of EXPECTED) {
  test(`${adapter.key}: one record per page, with the source's wording kept out of the published fields`, async () => {
    const records = await read(adapter);
    assert.deepEqual(records.map((r) => r.title), pages.map(([title]) => title));
    records.forEach((r, i) => {
      assert.match(r.source_text!, pages[i]![1]);
      assert.deepEqual(r.fields, { ministry });
      assert.equal(r.external_id, r.source_url);
    });
  });

  test(`${adapter.key}: a new footer date or visitor count is not a change, a new figure or file is`, async () => {
    const texts = (rs: { source_text?: string }[]) => rs.map((r) => r.source_text);
    const before = texts(await read(adapter));
    const footer = await read(adapter, (html) => {
      const changed = html.replace("24.12.2026", "25.12.2026").replace("5918689", "5918999").replace("37169329", "37170000");
      assert.notEqual(changed, html);
      return changed;
    });
    assert.deepEqual(texts(footer), before);
    const content = texts(await read(adapter, (html) => html.replace(/\.pdf"|25\.00 Lakh|11,000/, "changed\"")));
    content.forEach((text, i) => assert.notEqual(text, before[i]));
  });

  test(`${adapter.key}: an error page, or a page cut short, throws`, async () => {
    await assert.rejects(read(adapter, () => "<html><body><h1>Service unavailable</h1></body></html>"), /scheme text was not found on https:/);
    await assert.rejects(read(adapter, (html) => html.slice(0, html.length / 2)), /scheme text was not found on https:/);
  });
}

test("a page that cannot be fetched fails the whole run", async () => {
  const fetchText = async (url: string) => (url.includes("vatsalya") ? Promise.reject(new Error("503")) : "");
  await assert.rejects(wcd.fetch({ ...ctx, fixtures: false, fetchText }), /503/);
});
