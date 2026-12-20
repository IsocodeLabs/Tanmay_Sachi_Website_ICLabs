import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { cleanAlt, suggestAltText } from "./alt-text.ts";
import { getSearchFigures, getUsage } from "./google.ts";

const realFetch = globalThis.fetch;
const VERTEX = ["VERTEX_PROJECT", "VERTEX_LOCATION", "VERTEX_MODEL"] as const;
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of VERTEX) delete process.env[k];
});

/** Answers the metadata server itself and hands every other call to `answer`. */
function fakeGoogle(answer: (body: Record<string, unknown>, url: string) => Response) {
  const urls: string[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    urls.push(url);
    if (url.startsWith("http://metadata.google.internal/")) return Response.json({ access_token: "t" });
    assert.equal((init.headers as Record<string, string>).authorization, "Bearer t");
    return answer(JSON.parse(String(init.body)), url);
  }) as typeof fetch;
  return urls;
}

test("unset or wrong settings give a note and call nobody", async () => {
  const urls = fakeGoogle(() => Response.json({}));
  for (const r of [await getUsage(""), await getUsage("G-ABC123"), await getSearchFigures("")]) assert.ok("note" in r);
  assert.equal(urls.length, 0);
});

test("usage: read-only scope, numbers from strings, cached for the hour", async () => {
  const urls = fakeGoogle((body) =>
    Response.json(body.dimensions ? { rows: [{ dimensionValues: [{ value: "/en" }], metricValues: [{ value: "7" }] }] } : { rows: [{ metricValues: [{ value: "3" }, { value: "12" }] }] }),
  );
  const expected = { data: { users: 3, views: 12, pages: [{ path: "/en", views: 7 }] } };
  assert.deepEqual(await getUsage("1"), expected);
  assert.match(urls[0] ?? "", /\?scopes=https:\/\/www\.googleapis\.com\/auth\/analytics\.readonly$/);
  const calls = urls.length;
  assert.deepEqual(await getUsage("1"), expected);
  assert.equal(urls.length, calls);
});

test("search figures: the site is encoded and an empty answer is zero, not an error", async () => {
  const urls = fakeGoogle(() => Response.json({}));
  const r = await getSearchFigures("sc-domain:example.invalid");
  assert.ok("data" in r && r.data.clicks === 0 && r.data.impressions === 0 && r.data.queries.length === 0);
  assert.ok(urls[1]?.includes("/sites/sc-domain%3Aexample.invalid/searchAnalytics/query"));
  // 28 days, both ends included.
  assert.equal((Date.parse(r.data.to) - Date.parse(r.data.from)) / 86_400_000, 27);
});

test("a refusal and an outage each give a note, and a failure is not cached", async () => {
  fakeGoogle(() => new Response("", { status: 403 }));
  const refused = await getUsage("2");
  assert.ok("note" in refused && /access/.test(refused.note));
  fakeGoogle(() => Response.json({ error: { message: "User does not have sufficient permissions for this property." } }, { status: 403 }));
  const why = await getUsage("3");
  assert.ok("note" in why && why.note.includes("(HTTP 403: User does not have sufficient permissions for this property.)"));
  globalThis.fetch = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  assert.ok("note" in (await getUsage("2")));
  fakeGoogle(() => Response.json({}));
  assert.ok("data" in (await getUsage("2")));
});

test("alt text: without held consent the image is never read or sent", async () => {
  for (const k of VERTEX) process.env[k] = "x";
  const urls = fakeGoogle(() => Response.json({}));
  for (const status of ["missing", "withdrawn", ""]) {
    const r = await suggestAltText(status, () => assert.fail("the image was read"));
    assert.ok("error" in r);
  }
  assert.equal(urls.length, 0);
});

test("alt text: a held image gives a suggestion; unset settings, a refusal and a bad answer give an error", async () => {
  const image = async () => (await import("sharp")).default({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).webp().toBuffer();
  assert.ok("error" in (await suggestAltText("held", image)));
  for (const k of VERTEX) process.env[k] = "x";
  const reply = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  fakeGoogle(() => reply('{"alt": " Women at \\n a sewing table. "}'));
  assert.deepEqual(await suggestAltText("held", image), { alt: "Women at a sewing table." });
  for (const bad of [() => new Response("", { status: 403 }), () => Response.json({}), () => reply("not json")]) {
    fakeGoogle(bad);
    assert.ok("error" in (await suggestAltText("held", image)));
  }
});

test("alt text: empty, too long and Hindi answers are dropped", () => {
  for (const bad of [undefined, 4, " ", "a".repeat(301), "सिलाई करती महिला"]) assert.equal(cleanAlt(bad), null);
});
