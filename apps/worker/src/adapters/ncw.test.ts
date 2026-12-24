import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ncw } from "./ncw.ts";

const page = readFileSync(new URL("../../fixtures/ncw.html", import.meta.url), "utf8");
const meta = { source_name: "National Commission for Women", licence: "permission needed", fetched_at: "2026-12-24T00:00:00.000Z" };
const parse = (body: string) => ncw.parse(body, meta);
const { records, errors } = parse(page);
const find = (slug: string) => records.find((r) => r.slug === slug)!;

test("the Commission's layout gives one record per named scheme, with its ministry", () => {
  assert.deepEqual(errors, []);
  assert.deepEqual(records.map((r) => [r.title, r.fields.ministry]), [
    ["Mahila Kisan Sashaktikaran Pariyojana (MKSP)", "Ministry of Agriculture and Farmers Welfare"],
    ["Rashtriya Mahila Kisan Yojana", "Ministry of Agriculture and Farmers Welfare"],
    ["Prime Minister’s Employment Generation Programme (PMEGP)", "Ministry of Micro, Small & Medium Enterprises (MSME)"],
    ["Women in Steel Program", "Ministry of Steel"],
    ["New Swarnima Scheme for Women", "Ministry of Social Justice and Empowerment"],
    ["Mahila Samridhi Yojana (MSY)", "Ministry of Social Justice and Empowerment"],
    ["Technology Development and Utilization Programme for Women (TDUPW)", "Ministry of Science and Technology"],
    ["SERB-POWER (Promoting Opportunities for Women in Exploratory Research)", "Ministry of Science and Technology"],
    ["Pradhan Mantri Awas Yojana – Gramin (PMAY-G)", "Ministry of Rural Development"],
    ["USTTAD (Upgrading the Skills and Training in Traditional Arts/Crafts for Development)", "Ministry of Minority Affairs"],
    ["Ayush based activities with “Poshan Maah” and “Poshan Pakhwada”", "Ministry of AYUSH"],
    ["Sanchar Shakti", "Ministry of Communications"],
    ["The Women and Climate Change (WCC) initiative", "Ministry of Environment, Forest, and Climate Change"],
    ["Pradhan Mantri Mudra Yojana (PMMY)", "Ministry of Finance"],
  ]);
});

test("the page's wording is kept for the reviewer and never in the published fields", () => {
  assert.deepEqual(find("new-swarnima-scheme-for-women"), {
    external_id: "new-swarnima-scheme-for-women",
    slug: "new-swarnima-scheme-for-women",
    title: "New Swarnima Scheme for Women",
    status: "open",
    state: "central",
    category: null,
    fields: { ministry: "Ministry of Social Justice and Empowerment" },
    ...meta,
    source_url: "https://www.ncw.gov.in/publications/women-centric-schemes-by-different-ministries-of-government-of-india-goi/",
    source_text: [
      "New Swarnima Scheme for Women:",
      "Objective: Example aim with bold words in it.",
      "Key Features:",
      "First point: Up to Rs 1,00,000 in this example.",
      "Second point: Example detail.",
    ].join("\n"),
  });
  for (const r of records) assert.deepEqual(Object.keys(r.fields), ["ministry"]);
});

test("a description on the same line as the name is kept, with entities decoded", () => {
  assert.match(find("usttad-upgrading-the-skills-and-training-in-traditional-arts-crafts-for-developm").source_text!, /for Development\): Invented description after the bracket$/);
  assert.match(find("serb-power-promoting-opportunities-for-women-in-exploratory-research").source_text!, /Invented text about A&B and C&D\. \(Invented closing note\)$/);
  assert.equal(find("mahila-samridhi-yojana-msy").source_text, [
    "Mahila Samridhi Yojana (MSY) has an invented description that runs on from its name. It ends with two points:",
    "Point one (P1): Example detail.",
    "Point two: Example detail.",
  ].join("\n"));
});

test("a scheme listed under two ministries is one record with both texts", () => {
  assert.equal(find("mahila-kisan-sashaktikaran-pariyojana-mksp").source_text, [
    "Mahila Kisan Sashaktikaran Pariyojana (MKSP)",
    "Objective: First example aim.",
    "Focus: First example focus.",
    "Ministry of Rural Development",
    "Mahila Kisan Sashaktikaran Pariyojana (MKSP)",
    "Objective: Second example aim.",
    "Key Features:",
    "Example feature.",
    "Another example feature",
  ].join("\n"));
});

test("sentences without a leading name are skipped, and nothing outside the list gets in", () => {
  assert.match(page, /side panel[\s\S]*Sanitary Napkin Distribution[\s\S]*Shakti Scheme[\s\S]*Last Updated On/);
  assert.doesNotMatch(JSON.stringify(records), /side panel|Sanitary Napkin|Shakti Scheme|Last Updated/);
  assert.deepEqual(parse(page.replace("24.12.2026", "25.12.2026")).records, records);
});

test("an error page, a cut-off page or a nearly empty list fails instead of looking complete", () => {
  assert.throws(() => parse("<html><head><title>Service &amp; Error</title></head><body>Sorry</body></html>"), /no list of schemes \(page title: "Service & Error"\)/);
  assert.throws(() => parse(""), /page title: "none"/);
  assert.throws(() => parse(page.slice(0, page.indexOf("Ministry of Finance"))), /no list of schemes/);
  assert.throws(() => parse(page.replace(/<\/li>\s*<\/ol>\s*<\/li>\s*<\/ol>(?=\s*<\/div>)/, "")), /broken or cut off/);
  assert.throws(() => parse(page.replace(/<li><strong>Ministry of Steel[\s\S]*<\/ol>(?=\s*<\/div>)/, "</ol>")), /only 3 schemes/);
});

test("a ministry that cannot be read is reported, so its schemes are not taken as withdrawn", () => {
  const r = parse(page.replace("<strong>Ministry of Steel</strong>", "Ministry of Steel"));
  assert.deepEqual(r.errors, ["item 2: missing ministry name"]);
  assert.equal(r.records.length, records.length - 1);
});
