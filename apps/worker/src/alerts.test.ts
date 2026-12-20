import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { alertMail, outcome, runAlerts, unsubscribeToken, type Claim } from "./alerts.ts";
import { fill, sendPhone } from "./messaging.ts";

const SECRET = "s1";
const claim = (over: Partial<Claim> = {}): Claim => {
  const c = { id: "o1", channel: "email", address: "a@example.invalid", locale: "en", attempts: 1, kind: "scheme_closing", title: "Loan <b>", slug: "loan", closes_on: "2027-03-31", ...over } as Claim;
  return { ...c, unsubscribe_token_hash: createHash("sha256").update(unsubscribeToken(c.address, SECRET)).digest("hex"), ...over };
};

/** The database as the worker sees it: claims are handed out once, updates are recorded. */
function fakeDb(claims: Claim[], { enabled = true, templates = [] as object[] } = {}) {
  const calls: string[] = [];
  const outbox: Record<string, Record<string, unknown>> = {};
  const cutoffs: string[] = []; // of the update that writes off rows waiting too long, kept in outbox.pending
  let waiting = [...claims];
  const chain = (data: unknown) => {
    const q: Record<string, unknown> = { data, error: null };
    for (const k of ["select", "eq", "single", "maybeSingle"]) q[k] = () => q;
    q.lt = (_: string, before: string) => (cutoffs.push(before), calls.push("expire"), q);
    return q;
  };
  const db = {
    rpc: async (fn: string, args?: { p_limit: number }) => {
      calls.push(fn);
      if (fn === "queue_alerts") return { data: claims.length, error: null };
      const batch = waiting.slice(0, args!.p_limit);
      waiting = waiting.slice(args!.p_limit);
      return { data: batch, error: null };
    },
    from: (table: string) => ({
      insert: () => chain({ id: "j1" }),
      select: () => chain(table === "feature_flags" ? { enabled } : templates),
      update: (row: Record<string, unknown>) => ({
        eq: (_: string, id: string) => {
          if (table === "outbox") outbox[id] = row;
          return chain(null);
        },
      }),
    }),
  };
  return { db: db as unknown as SupabaseClient, calls, outbox, cutoffs };
}

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
let requests: Array<{ url: string; headers: Record<string, string>; body: any }> = [];
const answer = (reply: () => Response | Promise<Response>) => {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    requests.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return reply();
  }) as typeof fetch;
};
beforeEach(() => {
  requests = [];
  Object.assign(process.env, { POSTMARK_SERVER_TOKEN: "t", MAIL_FROM: "f@example.invalid", UNSUBSCRIBE_SECRET: SECRET, SITE_URL: "https://site.example/" });
  answer(() => Response.json({ MessageID: "m1" }));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

test("switched off: nothing is matched, claimed or sent", async () => {
  const f = fakeDb([claim()], { enabled: false });
  assert.equal((await runAlerts(f.db)).status, "skipped");
  assert.deepEqual([f.calls, requests.length], [[], 0]);
});

test("a missing secret or site address fails the run before anything is matched", async () => {
  delete process.env.UNSUBSCRIBE_SECRET;
  const f = fakeDb([claim()]);
  const r = await runAlerts(f.db);
  assert.equal(r.status, "failed");
  assert.match(String(r.detail.error), /UNSUBSCRIBE_SECRET/);
  assert.deepEqual(f.calls, []);
});

test("mail that is not set up, or a site address links cannot use, fails the run before anything is matched", async () => {
  for (const [name, value] of [["POSTMARK_SERVER_TOKEN", ""], ["MAIL_FROM", ""], ["SITE_URL", "site.example"]] as const) {
    const before = process.env[name];
    process.env[name] = value;
    const f = fakeDb([claim()]);
    const r = await runAlerts(f.db);
    process.env[name] = before;
    assert.equal(r.status, "failed", name);
    assert.match(String(r.detail.error), new RegExp(name));
    assert.deepEqual(f.calls, []);
  }
});

test("a provider that takes nothing stops the run, so the other alerts keep their tries", async () => {
  for (const reply of [() => new Response("{}", { status: 429 }), () => Promise.reject(new DOMException("late", "TimeoutError"))]) {
    requests = [];
    answer(reply);
    const f = fakeDb(Array.from({ length: 23 }, (_, i) => claim({ id: `o${i}` })));
    const r = await runAlerts(f.db);
    assert.equal(r.status, "failed");
    assert.match(String(r.detail.error), /took none/);
    assert.equal(requests.length, 10);
  }
});

test("alerts that waited more than 7 days, such as while switched off, are written off before anything is sent", async () => {
  const f = fakeDb([claim()]);
  await runAlerts(f.db);
  assert.deepEqual(f.calls.slice(0, 3), ["queue_alerts", "expire", "claim_alerts"]);
  assert.deepEqual(f.outbox.pending, { status: "skipped", last_error: "waited more than 7 days" });
  assert.ok(Math.abs(Date.now() - 7 * 86_400_000 - Date.parse(f.cutoffs[0]!)) < 60_000);
});

test("every claim is sent once, more than one batch included, with its provider id", async () => {
  const f = fakeDb(Array.from({ length: 23 }, (_, i) => claim({ id: `o${i}` })));
  const r = await runAlerts(f.db);
  assert.equal(r.status, "succeeded");
  assert.equal(requests.length, 23);
  assert.deepEqual(r.detail.counts, { accepted: 23, pending: 0, failed: 0, skipped: 0 });
  assert.equal(f.outbox.o22?.status, "accepted");
  assert.equal(f.outbox.o22?.provider_message_id, "m1");
});

test("the email can be stopped in one click, says which scheme, and escapes it", async () => {
  await runAlerts(fakeDb([claim()]).db);
  const { body } = requests[0]!;
  const token = unsubscribeToken("a@example.invalid", SECRET);
  assert.equal(body.MessageStream, "broadcast");
  assert.deepEqual(body.Headers, [
    { Name: "List-Unsubscribe", Value: `<https://site.example/api/unsubscribe?list=alerts&token=${token}>` },
    { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
  ]);
  assert.equal(body.Subject, "Closing on 31 March 2027: Loan <b>");
  assert.ok(!body.HtmlBody.includes("<b>") && body.HtmlBody.includes("Loan &lt;b&gt;"));
  for (const path of ["/en/schemes/loan", `/en/preferences?token=${token}`, `/en/unsubscribe?list=alerts&token=${token}`]) assert.ok(body.TextBody.includes(path), path);
});

test("no wording tells the reader they are eligible", () => {
  for (const kind of ["scheme_opened", "scheme_changed", "scheme_closing", "scheme_shut"] as const) {
    assert.doesNotMatch(alertMail(claim({ kind }), "https://site.example", "t").text, /you (are|may be|might be|will be) eligible|you qualify|entitled/i);
  }
});

test("a refusal is retried up to three tries; an unknown outcome never is", async () => {
  answer(() => new Response("{}", { status: 500 }));
  const first = fakeDb([claim()]);
  assert.equal((await runAlerts(first.db)).status, "failed"); // nothing got through
  assert.deepEqual(first.outbox.o1, { status: "pending", last_error: "HTTP 500" });
  const last = fakeDb([claim({ attempts: 3 })]);
  await runAlerts(last.db);
  assert.equal(last.outbox.o1?.status, "failed");

  for (const reply of [() => Promise.reject(new DOMException("late", "TimeoutError")), () => new Response("", { status: 504 })]) {
    answer(reply);
    const f = fakeDb([claim()]);
    await runAlerts(f.db);
    assert.equal(f.outbox.o1?.status, "failed");
  }
  answer(() => Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } })));
  const refused = fakeDb([claim()]);
  await runAlerts(refused.db);
  assert.equal(refused.outbox.o1?.status, "pending");
});

test("a secret that differs from the website's sends nothing", async () => {
  const f = fakeDb([claim({ unsubscribe_token_hash: "0".repeat(64) })]);
  await runAlerts(f.db);
  assert.equal(requests.length, 0);
  assert.match(String(f.outbox.o1?.last_error), /UNSUBSCRIBE_SECRET/);
});

const sms = { key: "scheme_closing", channel: "sms", language: "en", provider_ref: "DLT-9", body: "{{title}} closes {{closes_on}}. Stop: {{stop_link}}" };
const wa = { ...sms, channel: "whatsapp", provider_ref: "scheme_closing_v1" };
const phones = [claim({ id: "w", channel: "whatsapp", address: "+919876543210" }), claim({ id: "s", channel: "sms", address: "+919876543210" })];

test("WhatsApp and SMS are skipped without a provider or without an approved template", async () => {
  const f = fakeDb(phones, { templates: [sms, wa] });
  assert.equal((await runAlerts(f.db)).status, "succeeded");
  assert.deepEqual([f.outbox.w?.status, f.outbox.s?.status, requests.length], ["skipped", "skipped", 0]);
});

test("WhatsApp uses Meta's template shape; SMS carries the DLT template id and the filled text", async () => {
  Object.assign(process.env, {
    WHATSAPP_PROVIDER_PHONE_NUMBER_ID: "123", WHATSAPP_PROVIDER_TOKEN: "wt",
    SMS_PROVIDER_URL: "https://sms.example/send", SMS_PROVIDER_TOKEN: "st", SMS_PROVIDER_SENDER_ID: "SENDER", SMS_PROVIDER_ENTITY_ID: "E1",
  });
  answer(() => Response.json({ messages: [{ id: "wamid.1" }], message_id: "sms-1" }));
  const f = fakeDb(phones, { templates: [sms, wa] });
  await runAlerts(f.db);
  const stop = `https://site.example/en/unsubscribe?list=alerts&token=${unsubscribeToken("+919876543210", SECRET)}`;
  const [w, s] = [requests.find((r) => r.url.includes("facebook"))!, requests.find((r) => r.url.includes("sms.example"))!];
  assert.equal(w.url, "https://graph.facebook.com/v24.0/123/messages");
  assert.equal(w.headers.Authorization, "Bearer wt");
  assert.deepEqual(w.body, {
    messaging_product: "whatsapp", to: "+919876543210", type: "template",
    template: { name: "scheme_closing_v1", language: { code: "en" }, components: [{ type: "body", parameters: ["Loan <b>", "31 March 2027", stop].map((text) => ({ type: "text", text })) }] },
  });
  assert.equal(s.body.dlt_template_id, "DLT-9");
  assert.equal(s.body.message, `Loan <b> closes 31 March 2027. Stop: ${stop}`);
  assert.deepEqual([f.outbox.w?.provider_message_id, f.outbox.s?.provider_message_id], ["wamid.1", "sms-1"]);
});

test("small parts: variables, an accepted message without an id, an unconfigured channel", async () => {
  assert.deepEqual(fill("{{link}} {{title}} {{link}}", { link: "L", title: "T" }), { text: "L T L", params: ["L", "T", "L"] });
  assert.equal(outcome({ sent: true, id: "unknown" }, 1).status, "accepted");
  assert.deepEqual(await sendPhone("sms", "+919876543210", sms, {}), { skipped: true });
});

// The website's lib/mail.test.ts holds the same example: a link made here must work there.
test("the unsubscribe token is the website's", () => {
  assert.equal(unsubscribeToken(" A@Example.invalid ", "s1"), "vqGoIPzdShg5AnE96YHYA21wHOn-IeZ0OkiTWHniW9Q");
});

test("messaging.ts is the same file in both apps", async () => {
  const read = (path: string) => readFile(new URL(path, import.meta.url), "utf8");
  assert.equal(await read("./messaging.ts"), await read("../../web/lib/messaging.ts"));
});
