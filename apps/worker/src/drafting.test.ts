import { test } from "node:test";
import assert from "node:assert/strict";
import { draftSummary, sourceText } from "./drafting.ts";
import { figures, rejectReason, MAX_SUMMARY_CHARS } from "./validate.ts";

const SOURCE = "Loans of up to ₹10 lakh for women entrepreneurs. Interest subvention of 3% per year. Apply by 31 March 2027. Repay within five years.";

// --- figures -----------------------------------------------------------------

test("figures: lakh, crore, Indian and western grouping normalise to one value", () => {
  for (const s of ["₹10 lakh", "Rs. 10,00,000", "Rs 1,000,000", "INR 1000000", "10 lakh rupees", "ten lakh rupees", "₹0.1 crore"]) {
    assert.ok(figures(s).has("₹1000000"), s);
  }
  assert.ok(figures("₹1.5 crore").has("₹15000000"));
  assert.ok(figures("a lakh rupees").has("₹100000"));
  assert.ok(figures("२ लाख").has("2"), "Devanagari digits");
});

test("figures: percentages are tagged; months are figures", () => {
  assert.deepEqual([...figures("10 per cent")].sort(), ["10", "10%"]);
  assert.ok(figures("10 percent").has("10%"));
  assert.ok(figures("Opens in March").has("march"));
  assert.ok(!figures("Women may apply").has("may"));
});

// --- rejectReason ------------------------------------------------------------

test("accepts a faithful draft, with figures written differently from the source", () => {
  const draft = "The scheme offers loans of up to Rs 10,00,000 to women entrepreneurs, with an interest subvention of 3 percent a year. Applications close on 31 March 2027, and loans are repaid within 5 years.";
  assert.equal(rejectReason(draft, SOURCE), null);
});

test("rejects figures not in the source", () => {
  const cases: [string, string][] = [
    ["Loans of up to ₹20 lakh.", "₹2000000"],
    ["Loans of up to ₹1 crore.", "₹10000000"],
    ["Interest subvention of 4%.", "4%"],
    ["Five years means 5% back.", "5%"], // 5 is in the source, 5% is not
    ["Loans of up to ₹5.", "₹5"], // a bare number becomes an amount
    ["Apply by 30 April 2027.", "30"],
    ["Apply by 31 March 2028.", "2028"],
    ["Apply in June.", "june"],
    ["Over 2,500 women have applied.", "2500"],
    ["Repay within twelve years.", "12"],
  ];
  for (const [draft, figure] of cases) {
    const reason = rejectReason(draft, SOURCE);
    assert.ok(reason?.startsWith("figures not in the source") && reason.includes(figure), `${draft} -> ${reason}`);
  }
});

test("rejects eligibility language", () => {
  for (const draft of [
    "You are eligible for a loan.",
    "You're entitled to support.",
    "If you run a business, you qualify.",
    "You will get a loan.",
    "You can receive support.",
    "Approval is guaranteed.",
    "Support is assured for every applicant.",
    "Women are sure to get a loan.",
    "The bank will definitely approve it.",
  ]) {
    assert.match(rejectReason(draft, SOURCE) ?? "", /^eligibility language/, draft);
  }
  assert.equal(rejectReason("Women entrepreneurs can apply for a loan.", SOURCE), null);
});

test("rejects empty, over-length and non-English output", () => {
  assert.equal(rejectReason("   ", SOURCE), "empty draft");
  assert.match(rejectReason("a".repeat(MAX_SUMMARY_CHARS + 1), SOURCE) ?? "", /longer than/);
  assert.equal(rejectReason("महिलाओं के लिए ऋण।", SOURCE), "draft is not English");
});

// --- draftSummary ------------------------------------------------------------

const ENV = { VERTEX_PROJECT: "p", VERTEX_LOCATION: "asia-south1", VERTEX_MODEL: "gemini-flash" };
const RECORD = { title: "Women Enterprise Loan", category: "Business", fields: { benefit: SOURCE, tags: ["Women"] } };

function fakeFetch(summary: unknown, calls: { url: string; init?: RequestInit }[] = []): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes("metadata.google.internal")) return Response.json({ access_token: "tok" });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ summary_en: summary }) }] } }] });
  }) as typeof fetch;
}

test("not configured: returns rejected without calling anything", async () => {
  let called = false;
  const res = await draftSummary(RECORD, { budget: { remaining: 5 }, env: {}, fetch: (async () => { called = true; }) as unknown as typeof fetch });
  assert.deepEqual(res, { rejected: "drafting not configured" });
  assert.equal(called, false);
});

test("accepted draft is marked ai_drafted; request uses metadata token, Vertex URL and a response schema", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const budget = { remaining: 2 };
  const res = await draftSummary(RECORD, { budget, env: ENV, fetch: fakeFetch(" Loans of up to ₹10 lakh for women entrepreneurs. ", calls) });
  assert.deepEqual(res, { summary_en: "Loans of up to ₹10 lakh for women entrepreneurs.", ai_drafted: true });
  assert.equal(budget.remaining, 1);
  assert.equal((calls[0]!.init!.headers as Record<string, string>)["Metadata-Flavor"], "Google");
  assert.equal(calls[1]!.url, "https://asia-south1-aiplatform.googleapis.com/v1/projects/p/locations/asia-south1/publishers/google/models/gemini-flash:generateContent");
  assert.equal((calls[1]!.init!.headers as Record<string, string>).authorization, "Bearer tok");
  const body = JSON.parse(String(calls[1]!.init!.body));
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  assert.deepEqual(body.generationConfig.responseSchema.required, ["summary_en"]);
});

test("validator failure, cap, bad output and network errors come back as rejected", async () => {
  const bad = await draftSummary(RECORD, { budget: { remaining: 1 }, env: ENV, fetch: fakeFetch("You are eligible for ₹50 lakh.") });
  assert.match("rejected" in bad ? bad.rejected : "accepted", /^eligibility language/);
  assert.deepEqual(await draftSummary(RECORD, { budget: { remaining: 0 }, env: ENV, fetch: fakeFetch("x") }), { rejected: "per-run drafting cap reached" });
  assert.deepEqual(await draftSummary(RECORD, { budget: { remaining: 1 }, env: ENV, fetch: fakeFetch(42) }), { rejected: "output does not match the schema" });
  const boom = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
  assert.deepEqual(await draftSummary(RECORD, { budget: { remaining: 1 }, env: ENV, fetch: boom }), { rejected: "drafting failed: offline" });
  const http500 = (async (u: string) => (String(u).includes("metadata") ? Response.json({ access_token: "t" }) : new Response("", { status: 500 }))) as unknown as typeof fetch;
  assert.deepEqual(await draftSummary(RECORD, { budget: { remaining: 1 }, env: ENV, fetch: http500 }), { rejected: "model request failed: HTTP 500" });
});

test("sourceText flattens the record's own fields", () => {
  assert.equal(sourceText({ title: "T", category: null, fields: { a: "x", b: [1, { c: "y" }] } }), "T\nx\n1\ny");
});
