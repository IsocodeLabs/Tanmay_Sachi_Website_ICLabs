import assert from "node:assert/strict";
import { test } from "node:test";
import { getArticleBySlug, getArticles, getCredentials, getMetrics, getProjectBySlug, getRelatedSchemes, getSchemes, getSeo, getSlotImages, getTeam, getWomenSchemes, hindiNeeds, SEARCH_MAX, searchSite, toSearchQuery, type Db } from "./queries.ts";

type Row = Record<string, unknown>;

/** A stand-in for the Supabase client: applies eq/in filters to canned view rows, ignores ordering. */
function stub(views: Record<string, Row[] | { error: { code: string } }>): Db {
  return {
    from(view: string) {
      const source = views[view] ?? [];
      const filters: Array<(r: Row) => boolean> = [];
      const builder = {
        select: () => builder,
        order: () => builder,
        eq: (col: string, v: unknown) => (filters.push((r) => r[col] === v), builder),
        in: (col: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[col])), builder),
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve(Array.isArray(source) ? { data: source.filter((r) => filters.every((f) => f(r))), error: null } : { data: null, ...source }).then(ok),
      };
      return builder;
    },
  } as unknown as Db;
}

const article = (locale: string, title: string) => ({
  id: "a1", slug: "project-report", kind: "guide", read_minutes: 12, related_article_ids: [], published_at: "2026-08-14T00:00:00Z",
  locale, title, summary: null, body: { text: "…" }, toc: null, sources: null,
});

test("a Hindi page uses the published Hindi translation", async () => {
  const db = stub({ articles_public: [article("en", "EN title"), article("hi", "HI title")] });
  const [a] = await getArticles(db, "hi");
  assert.equal(a?.title, "HI title");
  assert.equal(a?.fellBack, false);
});

test("a Hindi page falls back to English and says so", async () => {
  const db = stub({ articles_public: [article("en", "EN title")] });
  const a = await getArticleBySlug(db, "project-report", "hi");
  assert.equal(a?.title, "EN title");
  assert.equal(a?.fellBack, true);
});

test("an English page never shows Hindi, and an unknown slug is null", async () => {
  const db = stub({ articles_public: [article("en", "EN title"), article("hi", "HI title")] });
  assert.equal((await getArticleBySlug(db, "project-report", "en"))?.title, "EN title");
  assert.equal(await getArticleBySlug(db, "nope", "en"), null);
});

test("bilingual fields fall back per value", async () => {
  const member = { id: "t1", name: "A", is_grievance_officer: false, position: 0, photo_path: null, credential_line: null, declared_interests: null };
  const db = stub({ team_members_public: [{ ...member, role: { en: "Director", hi: "  " } }, { ...member, id: "t2", role: { en: "Director", hi: "HI role" } }] });
  const [blank, translated] = await getTeam(db, "hi");
  assert.deepEqual([blank?.role, blank?.fellBack], ["Director", true]);
  assert.deepEqual([translated?.role, translated?.fellBack], ["HI role", false]);
});

test("rows that fail validation are dropped, the rest kept", async () => {
  const db = stub({ articles_public: [article("en", "ok"), { ...article("en", "bad"), id: "a2", kind: "advert" }] });
  const rows = await getArticles(db, "en");
  assert.deepEqual(rows.map((r) => r.title), ["ok"]);
});

test("no database, or a view that does not exist yet, gives empty results", async () => {
  assert.deepEqual(await getArticles(null, "en"), []);
  assert.equal(await getProjectBySlug(null, "x", "en"), null);
  assert.deepEqual(await getSchemes(stub({ schemes_public: { error: { code: "42P01" } } }), "en"), []);
});

test("a metric without a verified row has a null value, so the page shows —", async () => {
  const db = stub({ metrics_public: [{ key: "districts", label: { en: "Districts" }, value: "3", unit: null, source_name: "Register", source_url: "https://example.org", verified_at: "2026-08-01T00:00:00Z" }] });
  const [women, districts] = await getMetrics(db, "en", ["women_supported", "districts"]);
  assert.equal(women?.value, null);
  assert.equal(districts?.value, 3);
});

test("every credential is present; one without a row is not held", async () => {
  const db = stub({ credentials_public: [{ key: "80g", is_granted: false, public_note: { en: "Applied" }, value: null, granted_at: null, certificate_path: null }] });
  const creds = await getCredentials(db, "hi");
  assert.equal(creds["12ab"].is_granted, false);
  assert.equal(creds["80g"].public_note, "Applied");
  assert.equal(creds["80g"].fellBack, true);
  assert.equal((await getCredentials(null, "en")).fcra.is_granted, false);
});

test("schemes take Hindi from scheme translations and carry their amount bands", async () => {
  const scheme = {
    id: "s1", slug: "mudra", title: "Mudra", summary: "EN summary", status: "open", state: "central", category: null, fields: {},
    source_name: "mudra.org.in", source_url: "https://mudra.org.in", licence: "GODL", fetched_at: null, verified_at: "2026-08-28T00:00:00Z",
    women_relevance: null, is_stale: false,
  };
  const db = stub({
    schemes_public: [scheme, { ...scheme, id: "s2", slug: "pmegp", title: "PMEGP" }],
    scheme_translations_public: [{ scheme_id: "s1", locale: "hi", title: "HI Mudra", summary: null, body: null }],
    scheme_tranches_public: [{ id: "b1", scheme_id: "s1", position: 0, label: { en: "Shishu" }, min_paise: null, max_paise: 5_000_000, raw_text: null }],
  });
  const [mudra, pmegp] = await getSchemes(db, "hi");
  assert.equal(mudra?.title, "HI Mudra");
  assert.equal(mudra?.summary, "EN summary");
  assert.deepEqual(mudra?.tranches.map((b) => [b.label, b.max_paise]), [["Shishu", 5_000_000]]);
  assert.equal(mudra?.fellBack, true); // the band label is English
  assert.deepEqual([pmegp?.title, pmegp?.fellBack, pmegp?.tranches.length], ["PMEGP", true, 0]);
});

test("project facts from 0016 localise, and a row from before 0016 still reads", async () => {
  const base = {
    id: "p1", slug: "skills", pillar_slug: null, status: "active", progress_percent: 40, location: null, is_featured: true,
    published_at: "2026-08-14T00:00:00Z", locale: "en", title: "Skills", summary: null, body: null, unknowns: null,
  };
  const old = await getProjectBySlug(stub({ projects_public: [base] }), "skills", "en");
  assert.deepEqual([old?.measures, old?.raised_paise, old?.state, old?.plan], [[], null, null, null]); // plan: 0045

  const db = stub({ projects_public: [{ ...base, measures: [{ en: "Placement", hi: "HI placement" }, { en: "Income" }], community: { en: "Weavers" }, raised_paise: 900000, plan: { text: "Train, then place." } }] });
  const p = await getProjectBySlug(db, "skills", "hi");
  assert.deepEqual(p?.measures, ["HI placement", "Income"]);
  assert.deepEqual([p?.community, p?.raised_paise, p?.fellBack, p?.plan], ["Weavers", 900000, true, "Train, then place."]);
});

test("the public scheme list keeps only women-only and women-priority schemes", async () => {
  const scheme = (id: string, women_relevance: string | null) => ({
    id, slug: id, title: id, summary: null, status: "open", state: "central", category: null, fields: {},
    source_name: null, source_url: null, licence: null, fetched_at: null, verified_at: null, women_relevance, is_stale: false,
  });
  const db = stub({ schemes_public: [scheme("a", "women_priority"), scheme("b", "general"), scheme("c", null), scheme("d", "women_only")] });
  assert.deepEqual((await getWomenSchemes(db, "en")).map((s) => s.id), ["a", "d"]);
  assert.equal((await getSchemes(db, "en")).length, 4); // detail pages and attributions still see every published scheme
});

test("slot images: a Hindi page gets only images published in Hindi, and no database (or no 0017) gives none", async () => {
  const row = (slot: string, published_locales: string[]) => ({
    slot, variants: { "480": `media/${slot}/480.webp`, "960": `media/${slot}/960.webp` }, width: 1200, height: 800,
    alt_text: { en: "EN alt", hi: "HI alt" }, published_locales,
  });
  const db = stub({ media_slots_public: [row("home.hero_image", ["en", "hi"]), row("about.image", ["en"])] });
  const hi = await getSlotImages(db, "hi");
  assert.deepEqual(Object.keys(hi), ["home.hero_image"]);
  assert.equal(hi["home.hero_image"]?.alt, "HI alt");
  assert.deepEqual(Object.keys(await getSlotImages(db, "en")).sort(), ["about.image", "home.hero_image"]);
  assert.deepEqual(await getSlotImages(stub({ media_slots_public: { error: { code: "42P01" } } }), "en"), {});
});

test("team portraits: published only, and on a Hindi page only with Hindi alt text", async () => {
  const member = (id: string, photo_path: string | null) => ({
    id, name: id, role: { en: "Director", hi: "HI role" }, is_grievance_officer: false, position: 0, photo_path, credential_line: null, declared_interests: null,
  });
  const image = (public_path: string, published_locales: string[]) => ({
    public_path, variants: { "480": `${public_path}/480.webp` }, width: 480, height: 600, alt_text: { en: "EN alt", hi: "HI alt" }, published_locales,
  });
  const views = {
    team_members_public: [member("both", "p1"), member("english", "p2"), member("none", null)],
    media_public: [image("p1", ["en", "hi"]), image("p2", ["en"])],
  };
  const en = await getTeam(stub(views), "en");
  assert.deepEqual(en.map((m) => m.photo?.variants["480"]), ["p1/480.webp", "p2/480.webp", undefined]);
  assert.equal(en[0]?.photo?.alt, "EN alt");
  const hi = await getTeam(stub(views), "hi");
  assert.deepEqual(hi.map((m) => m.photo?.alt), ["HI alt", undefined, undefined]);
  assert.deepEqual(hi.map((m) => m.fellBack), [false, false, false]); // no picture shown, so no English on the page
  // An empty code is what a network failure gives.
  for (const code of ["42501", "57014", ""]) await assert.rejects(getTeam(stub({ ...views, media_public: { error: { code } } }), "en"), /media_public read failed/);
});

test("related schemes keep the staff's order and drop a link to a scheme no longer public", async () => {
  const scheme = (id: string) => ({
    id, slug: id, title: id, summary: null, status: "open", state: "central", category: null, fields: {},
    source_name: null, source_url: null, licence: null, fetched_at: null, verified_at: null, women_relevance: null, is_stale: false,
  });
  const db = stub({
    pillar_schemes_public: [{ pillar_id: "p1", scheme_id: "b", position: 0 }, { pillar_id: "p1", scheme_id: "a", position: 1 }, { pillar_id: "p1", scheme_id: "gone", position: 2 }],
    schemes_public: [scheme("a"), scheme("b")],
  });
  assert.deepEqual((await getRelatedSchemes(db, "en", "pillar", "p1")).map((s) => s.id), ["b", "a"]);
  assert.deepEqual(await getRelatedSchemes(db, "en", "article", "x"), []);
});

test("search input becomes a safe prefix query", () => {
  assert.equal(toSearchQuery("  Women's LOAN!  "), "women:* & s:* & loan:*");
  assert.equal(toSearchQuery("महिला उद्यम"), "महिला:* & उद्यम:*");
  // Query syntax and punctuation never reach to_tsquery.
  assert.equal(toSearchQuery("a & (b | !c) <-> d:*"), "a:* & b:* & c:* & d:*");
  assert.equal(toSearchQuery("'; drop table --"), "drop:* & table:*");
  assert.equal(toSearchQuery("   "), "");
  assert.equal(toSearchQuery("w ".repeat(20)).split(" & ").length, 8);
  assert.equal(toSearchQuery(`${"x".repeat(SEARCH_MAX)}tail`), `${"x".repeat(SEARCH_MAX)}:*`);
});

test("hostile search input is stripped to words or to nothing, and nothing never reaches the database", async () => {
  assert.equal(toSearchQuery("\u0000a\\b:*c"), "a:* & b:* & c:*");
  assert.equal(toSearchQuery("<script>alert(1)</script>"), "script:* & alert:* & 1:* & script:*");
  assert.equal(toSearchQuery("!!! ::: *** 🙂 \\"), "");
  assert.equal(toSearchQuery("ÉCOLE"), "école:*");
  const db = { from: () => { throw new Error("must not query"); } } as unknown as Db;
  assert.deepEqual(await searchSite(db, "en", "&|!<->:*"), []);
});

test("SEO fields: the largest share image, its alt text in the page's language, and no canonical column before 0030", async () => {
  const row = { path: "/work", locale: "en", title: "T", description: null, noindex: false, og_image_path: "media/a" };
  assert.deepEqual(await getSeo(stub({ seo_fields_public: [row] }), "/work", "en"), { title: "T", description: null, noindex: false, canonical_path: null, image: null, image_alt: "" });
  const withImage = { ...row, canonical_path: "/en", og_image_variants: { "960": "a/960.webp", "1600": "a/1600.webp", "480": "a/480.webp" }, og_image_alt: { en: "Alt" } };
  const seo = await getSeo(stub({ seo_fields_public: [withImage] }), "/work", "en");
  assert.deepEqual([seo?.image, seo?.image_alt, seo?.canonical_path], ["a/1600.webp", "Alt", "/en"]);
  assert.equal(await getSeo(stub({ seo_fields_public: [row] }), "/work", "hi"), null);
});

test("search: the best match comes first, and a word in the title counts double", async () => {
  const row = (id: string, title: string, summary: string) => ({ kind: "scheme", id, slug: id, locale: "en", title, summary });
  const rows = [row("a", "Micro finance", "Loans, also for a widow."), row("b", "Old age support", "A pension."), row("c", "Widow Pension (Goa)", "Monthly help."), row("d", "Pensions", "Monthly help.")];
  const b = { select: () => b, in: () => b, order: () => b, limit: () => b, textSearch: () => b, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok) };
  const db = { from: () => b } as unknown as Db;
  assert.deepEqual((await searchSite(db, "hi", "विधवा पेंशन")).map((h) => h.id), ["c", "d", "a", "b"]);
});

test("search: a sentence that matches nothing word for word falls back to its longer words", async () => {
  const asked: string[] = [];
  const row = { kind: "scheme", id: "s1", slug: "pmegp", locale: "en", title: "Business loan", summary: null };
  const db = {
    from: () => {
      let words = "";
      const b = { select: () => b, in: () => b, order: () => b, limit: () => b, textSearch: (_: string, w: string) => (asked.push((words = w)), b),
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: words.includes("|") ? [row] : [], error: null }).then(ok) };
      return b;
    },
  } as unknown as Db;
  assert.equal((await searchSite(db, "en", "I want to start a tailoring business")).length, 1);
  assert.deepEqual(asked, ["i:* & want:* & to:* & start:* & a:* & tailoring:* & business:*", "start:* | tailoring:* | business:*"]);
  asked.length = 0;
  assert.equal((await searchSite(db, "en", "zebra")).length, 0);
  assert.equal(asked.length, 1);
  // Schemes are in English: a Hindi question asks for the English words too. ज़ may be typed as one letter or two.
  asked.length = 0;
  assert.equal((await searchSite(db, "hi", "मुझे सिलाई का काम शुरू करना है")).length, 1);
  assert.match(asked[1] ?? "", /tailoring:\* \| sewing:\* \| business:\*$/);
  assert.deepEqual(hindiNeeds("बिज़नेस"), ["business:*"]);
  assert.deepEqual(hindiNeeds("बि\u095Bनेस लोन"), ["business:*", "loan:*"]);
  assert.deepEqual(hindiNeeds("loan"), []);
});
