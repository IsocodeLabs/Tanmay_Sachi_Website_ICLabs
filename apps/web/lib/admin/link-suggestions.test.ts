import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { linkSuggestions, suggestLinks, type Linkable } from "./link-suggestions.ts";

const item = (path: string, over: Partial<Linkable> = {}): Linkable => ({ path, title: path, text: "", keywords: [], categories: [], pillars: [], ...over });
const subject = { path: "/knowledge/me", keywords: ["mudra loan", "मुद्रा ऋण"], categories: ["Credit"], pillars: ["livelihoods"], linked: "" };
const paths = (list: { path: string }[]) => list.map((s) => s.path);

test("keyword, then category, then pillar; nothing unrelated, never itself, at most five", () => {
  const list = [
    item("/work/livelihoods", { pillars: ["livelihoods"] }),
    item("/schemes/credit", { categories: ["credit"] }),
    item("/schemes/mudra", { text: "Apply for a Mudra loan" }),
    item("/knowledge/hi", { title: "मुद्रा ऋण के कागज़" }),
    item("/knowledge/me", { keywords: ["mudra loan"] }),
    item("/schemes/other", { text: "Mudra loans", categories: ["Credit and savings"] }),
  ];
  const got = suggestLinks(subject, list);
  assert.deepEqual(paths(got), ["/schemes/mudra", "/knowledge/hi", "/schemes/credit", "/work/livelihoods"]);
  assert.equal(got[2]!.why, "same category");
  assert.equal(suggestLinks(subject, Array.from({ length: 9 }, (_, i) => item(`/projects/p${i}`, { pillars: ["livelihoods"] }))).length, 5);
});

test("an address already in the text is left out, a longer one that starts the same is not", () => {
  const list = [item("/schemes/mudra", { categories: ["Credit"] })];
  assert.deepEqual(suggestLinks({ ...subject, linked: "See https://site.example/en/schemes/mudra." }, list), []);
  assert.equal(suggestLinks({ ...subject, linked: "See /schemes/mudra-plus" }, list).length, 1);
});

test("candidates are read only from the published views, and one article's scheme gives it a category and a pillar", async () => {
  const tables: Record<string, unknown[]> = {
    articles_public: [{ id: "a1", slug: "me", locale: "en", title: "Me", summary: null, topic: null }],
    projects_public: [{ id: "p1", slug: "tailoring", locale: "en", title: "Tailoring", summary: null, pillar_slug: "livelihoods" }],
    pillars_public: [{ id: "l1", slug: "livelihoods", locale: "en", title: "Livelihoods", summary: null }],
    schemes_public: [
      { id: "s1", slug: "mudra", title: "Mudra", summary: null, category: "Credit" },
      { id: "s2", slug: "pmegp", title: "PMEGP", summary: null, category: "Credit" },
    ],
    scheme_translations_public: [],
    pillar_schemes_public: [{ pillar_id: "l1", scheme_id: "s1" }],
    article_schemes: [
      { article_id: "a1", scheme_id: "s1", schemes: { slug: "mudra", category: "Credit" } },
      { article_id: "a1", scheme_id: "s9", schemes: { slug: "draft-scheme", category: "Credit" } },
    ],
    article_translations: [{ article_id: "draft", target_keyword: "mudra loan" }],
  };
  const db = {
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "not"]) q[m] = () => q;
      q.returns = () => Promise.resolve({ data: tables[table]! });
      return q;
    },
  } as unknown as SupabaseClient;
  const got = await linkSuggestions(db, { path: "/knowledge/me", articleId: "a1", keywords: ["mudra loan"], linked: "" });
  assert.deepEqual(paths(got), ["/schemes/pmegp", "/work/livelihoods", "/projects/tailoring"]);
});
