import assert from "node:assert/strict";
import { test } from "node:test";
import { runOnce } from "./engine.ts";
import { fakeDb } from "./fake-db.ts";
import { reviewerMail } from "./mail.ts";
import { ADAPTERS } from "./adapters/index.ts";
import type { CatalogueAdapter } from "./types.ts";

type Row = Record<string, unknown>;
const unique = { source_records: ["source_id", "external_id"] };
const source = (adapter_key: string): Row => ({
  id: adapter_key, name: adapter_key, base_url: "https://example.invalid", access_method: "api", licence: "none published",
  crawl_policy: null, adapter_key, is_enabled: true, last_success_at: null,
});
const tables = (over: Record<string, Row[]> = {}): Record<string, Row[]> => ({
  feature_flags: [{ key: "live_ingestion", enabled: true }],
  sources: [source("myscheme")],
  schemes: [],
  change_signals: [],
  source_records: [],
  ...over,
});
const item = (over: Row = {}): Row => ({ id: "a", name: "Women Loan", level: "Central", tags: ["Women"], url: "https://example.invalid/a", ...over });
/** Signals are 'open' by default in the database. */
const signals = (t: Record<string, Row[]>) => t.change_signals!.map((s) => Object.assign(s, { status: s.status ?? "open" }));
const run = (t: Record<string, Row[]>, only = ["myscheme"]) => runOnce(fakeDb(t, unique), { only, fixtures: true });

/** Runs with the source answering these bodies in turn. */
async function answering(key: string, bodies: string[], each: (n: number) => Promise<void>) {
  const adapter = ADAPTERS[key] as CatalogueAdapter;
  const real = adapter.fetch;
  try {
    for (const [n, body] of bodies.entries()) {
      adapter.fetch = async () => body;
      await each(n);
    }
  } finally {
    adapter.fetch = real;
  }
}
const listing = (...schemes: Row[]) => JSON.stringify({ schemes });

test("a run stores records and queues them for review; it writes no scheme, and a second run adds nothing", async () => {
  const t = tables();
  assert.equal((await run(t)).status, "succeeded");
  assert.deepEqual(signals(t).map((s) => s.kind), ["new", "new"]);
  await run(t);
  assert.equal(t.change_signals!.length, 2);
  assert.deepEqual(t.schemes, []);
});

test("the source's wording reaches the reviewer but is never proposed, and hand-picked pages skip the women-relevance bar", async () => {
  for (const key of ["ncw", "wcd", "nbcfdc", "mudra"]) {
    const t = tables({ sources: [source(key)] });
    const r = await run(t, [key]);
    assert.equal(r.status, "succeeded", JSON.stringify(r.detail));
    const raised = signals(t).map((s) => s.detail as { source_text: string; proposed: Row });
    assert.ok(raised.length > 0, key);
    if (key !== "ncw") assert.equal(raised.length, t.source_records!.length, key);
    for (const d of raised) {
      assert.ok(d.source_text, key);
      assert.deepEqual(Object.keys(d.proposed.fields as Row), ["ministry"]);
      assert.ok(!JSON.stringify(d.proposed).includes(d.source_text));
    }
    await run(t, [key]);
    assert.equal(t.change_signals!.length, raised.length, `${key}: a second run adds nothing`);
  }
});

test("two runs at the same moment both succeed and queue each change once", async () => {
  const t = tables();
  let results: { status: string }[] = [];
  await answering("myscheme", [listing(item(), item({ id: "b", name: "Women Grant" }))], async () => void (results = await Promise.all([run(t), run(t)])));
  assert.deepEqual(results.map((r) => r.status), ["succeeded", "succeeded"], JSON.stringify(results));
  assert.equal(t.source_records!.length, 2);
  assert.equal(t.change_signals!.length, 2);
});

test("more schemes than one database answer holds: an accepted scheme is not proposed again as new", async () => {
  const filler = Array.from({ length: 1000 }, (_, i) => ({ id: `s${i}`, slug: `other-${i}`, title: `Other ${i}` }));
  const t = tables({ schemes: [...filler, { id: "mine", slug: "women-loan", title: "Women Loan" }] });
  await answering("myscheme", [listing(item())], async () => void (await run(t)));
  assert.deepEqual(signals(t).map((s) => [s.kind, s.scheme_id]), [["changed", "mine"]]);
});

test("a source that goes back to an earlier value and changes again is reviewed each time", async () => {
  const t = tables({ schemes: [{ id: "s", slug: "women-loan" }] });
  const [a, b] = [listing(item({ category: "Loans" })), listing(item({ category: "Grants" }))];
  await answering("myscheme", [a, b, a, b], async (n) => {
    await run(t);
    const open = signals(t).filter((s) => s.status === "open");
    assert.equal(open.length, 1, `step ${n}`);
    Object.assign(t.schemes![0]!, (open[0]!.detail as { proposed: Row }).proposed); // a person approves it
    open[0]!.status = "accepted";
  });
  assert.equal(t.schemes![0]!.category, "Grants");
});

test("a new scheme that changes before anyone reviewed it waits once, with the latest content", async () => {
  const t = tables();
  await answering("myscheme", [listing(item({ description: "old" })), listing(item({ description: "latest" }))], async () => {
    await run(t);
    signals(t);
  });
  assert.deepEqual(t.change_signals!.map((s) => (s.detail as any).proposed.fields.description), ["latest"]);
});

test("a change still waiting is replaced when the source changes again, and withdrawn when the source takes it back", async () => {
  const t = tables({ schemes: [{ id: "s", slug: "women-loan" }] });
  const was = item({ category: "Loans" });
  const bodies = [was, { ...was, category: "Grants" }, { ...was, category: "Grants", description: "More" }, was].map((i) => listing(i));
  const proposed: string[][] = [];
  await answering("myscheme", bodies, async (n) => {
    await run(t);
    const open = signals(t).filter((s) => s.status === "open");
    proposed.push(open.map((s) => `${s.kind}: ${Object.keys((s.detail as { fields: Row }).fields).sort()}`));
    if (n > 0) return;
    Object.assign(t.schemes![0]!, (open[0]!.detail as { proposed: Row }).proposed);
    open[0]!.status = "accepted";
  });
  assert.deepEqual(proposed.slice(1), [["changed: category"], ["changed: category,fields"], []]);
});

test("a listing nobody can read fails the run instead of looking healthy", async () => {
  for (const body of [listing({ renamed: "x" }, { renamed: "y" }), "{}", listing()]) {
    const t = tables();
    await answering("myscheme", [body], async () => assert.equal((await run(t)).status, "failed", body));
    assert.equal(t.sources![0]!.last_success_at, null);
  }
});

test("a scheme gone from the source is queued once per disappearance", async () => {
  const other = item({ id: "b", name: "Women Grant" });
  const t = tables();
  const full = listing(item(), other);
  await answering("myscheme", [full, listing(other), listing(other), full, listing(other)], async (n) => {
    await new Promise((r) => setTimeout(r, 5)); // last_seen_at is compared in milliseconds
    await run(t);
    for (const s of signals(t)) {
      if (s.kind === "new") Object.assign(s, { status: "accepted", scheme_id: s.source_record_id });
      else s.status = "dismissed";
    }
    if (n === 0) t.schemes = t.change_signals!.map((s) => ({ id: s.scheme_id, ...(s.detail as { proposed: Row }).proposed }));
    assert.equal(t.change_signals!.filter((s) => s.kind === "disappeared").length, [0, 1, 1, 1, 2][n], `step ${n}`);
  });
});

test("an accepted PIB signal does not stop the next PIB item from re-fetching the scheme's catalogue record", async () => {
  const t = tables({
    sources: [source("myscheme"), source("pib")],
    schemes: [{ id: "s", slug: "x", title: "Example Women Enterprise Loan", is_published: true }],
    source_records: [
      { id: "cat", source_id: "myscheme", external_id: "fx-ms-001", current_hash: "" },
      { id: "old", source_id: "pib", external_id: "earlier", current_hash: "h" },
    ],
    change_signals: [
      { id: "1", status: "accepted", kind: "new", source_record_id: "cat", scheme_id: "s" },
      { id: "2", status: "accepted", kind: "changed", source_record_id: "old", scheme_id: "s" },
    ],
  });
  const r = await run(t, ["pib"]);
  assert.equal((r.detail.pib as any).refetch.myscheme.status, "succeeded", JSON.stringify(r.detail));
});

test("a mistyped command or a source that was never added fails, even while ingestion is off", async () => {
  for (const enabled of [true, false]) {
    const r = await run(tables({ feature_flags: [{ key: "live_ingestion", enabled }] }), ["link"]);
    assert.equal(r.status, "failed");
    assert.match(String(r.detail.error), /"link"/);
  }
  assert.match(String((await run(tables(), ["pib"])).detail.error), /"pib"/);
});

test("the reviewer hears once when a source stops working and once when it works again", async () => {
  const t = tables();
  const subjects: (string | undefined)[] = [];
  await answering("myscheme", ["{}", "{}", listing(item()), listing(item())], async () => void subjects.push(reviewerMail("ingest", await run(t))?.subject));
  assert.deepEqual(subjects, ["1 scheme source stopped working", undefined, "1 scheme source working again", undefined]);
});

test("an error that stops the whole run is mailed when it appears and when it clears, not while it repeats", async () => {
  const t = tables();
  const subjects: (string | undefined)[] = [];
  for (const [only, enabled] of [["link", true], ["links", true], ["myscheme", false], ["myscheme", true], ["myscheme", true]] as const) {
    t.feature_flags![0]!.enabled = enabled; // off: the run is skipped, which is not "working again"
    subjects.push(reviewerMail("ingest", await run(t, [only]))?.subject);
  }
  assert.deepEqual(subjects, ["Scheme ingest run failed", undefined, undefined, "Scheme ingest run working again", undefined]);
});
