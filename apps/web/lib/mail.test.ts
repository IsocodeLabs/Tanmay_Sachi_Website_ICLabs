import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashToken, newsletterRow, unsubscribeFrom, unsubscribeHeaders, unsubscribeToken } from "./forms/newsletter.ts";
import { sendMail } from "./mail.ts";
import { certificate10BEMail, donationReceiptMail, enquiryNotifyMail, layout, newsletterConfirmMail } from "./mail-templates.ts";

test("visitor text is escaped in the HTML and kept as-is in the text version", () => {
  const m = donationReceiptMail(`<script>alert("x")</script> & 'co'`, "https://example.invalid/r/1?a=1&b=2");
  assert.ok(!m.html.includes("<script>"));
  assert.ok(m.html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;co&#39;"));
  assert.ok(m.html.includes('href="https://example.invalid/r/1?a=1&amp;b=2"'));
  assert.ok(m.text.includes(`<script>alert("x")</script>`));
  assert.ok(certificate10BEMail("<b>", "2026-27", "https://example.invalid/c").html.includes("&lt;b&gt;"));
});

test("a button link must be http(s)", () => {
  assert.ok(!layout("S", ["p"], { label: "Go", url: "javascript:alert(1)" }).html.includes("javascript:"));
});

test("confirm mail links the confirm page; enquiry mail carries only the type and an admin link", () => {
  assert.match(newsletterConfirmMail("hi", "tok_1").text, /\/hi\/newsletter\/confirm\?token=tok_1/);
  const m = enquiryNotifyMail("grant");
  assert.match(m.text, /A grant or foundation enquiry/);
  assert.match(m.text, /\/admin\/enquiries\?status=new/);
  const c = enquiryNotifyMail("grant", true);
  assert.match(c.subject, /callback/);
  assert.match(c.text, /\/admin\/enquiries\?status=new&kind=callback/);
});

test("sendMail skips cleanly without configuration and never calls the network", async () => {
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = (async () => {
    called = true;
    return new Response("{}");
  }) as typeof fetch;
  try {
    delete process.env.POSTMARK_SERVER_TOKEN;
    process.env.MAIL_FROM = "from@example.invalid";
    assert.deepEqual(await sendMail({ to: "a@example.invalid", subject: "s", html: "h", text: "t" }), { skipped: true });
    process.env.POSTMARK_SERVER_TOKEN = "test-token";
    assert.deepEqual(await sendMail({ to: "", subject: "s", html: "h", text: "t" }), { skipped: true });
    assert.equal(called, false);
  } finally {
    process.env = saved;
    globalThis.fetch = realFetch;
  }
});

test("sendMail posts to Postmark; marketing mail goes on the broadcast stream", async () => {
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  try {
    process.env.POSTMARK_SERVER_TOKEN = "test-token";
    process.env.MAIL_FROM = "from@example.invalid";
    const headers = unsubscribeHeaders("a@example.invalid", "test-secret") ?? {};
    assert.deepEqual(await sendMail({ to: "a@example.invalid", subject: "s", html: "h", text: "t", headers }), { sent: true });
    assert.equal(calls[0]?.url, "https://api.postmarkapp.com/email");
    assert.equal((calls[0]?.init.headers as Record<string, string>)["X-Postmark-Server-Token"], "test-token");
    const body = JSON.parse(String(calls[0]?.init.body));
    assert.equal(body.MessageStream, "broadcast");
    assert.deepEqual(body.Headers[1], { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" });
  } finally {
    process.env = saved;
    globalThis.fetch = realFetch;
  }
});

test("unsubscribe token: stable per address, never contains it, and its hash is what the row stores", () => {
  const t = unsubscribeToken(" A@Example.invalid ", "s1");
  assert.equal(t, unsubscribeToken("a@example.invalid", "s1"));
  assert.notEqual(t, unsubscribeToken("a@example.invalid", "s2"));
  assert.match(String(t), /^[A-Za-z0-9_-]{43}$/);
  // The worker's alerts.test.ts holds the same example: a link made there must work here.
  assert.equal(t, "vqGoIPzdShg5AnE96YHYA21wHOn-IeZ0OkiTWHniW9Q");
  assert.equal(unsubscribeToken("a@example.invalid", ""), null);
  const h = unsubscribeHeaders("a@example.invalid", "s1");
  assert.ok(h?.["List-Unsubscribe"]?.includes(`/api/unsubscribe?token=${t}`));
  assert.ok(!h?.["List-Unsubscribe"]?.includes("a@example"));

  const saved = process.env.UNSUBSCRIBE_SECRET;
  process.env.UNSUBSCRIBE_SECRET = "s1";
  try {
    assert.equal(newsletterRow("a@example.invalid", "en", "v1").row.unsubscribe_token_hash, hashToken(String(t)));
  } finally {
    if (saved === undefined) delete process.env.UNSUBSCRIBE_SECRET;
    else process.env.UNSUBSCRIBE_SECRET = saved;
  }
});

test("unsubscribe sends only the token hash, and refuses a malformed token without asking the database", async () => {
  const rpcs: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const db = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcs.push({ fn, args });
      return { data: true, error: null };
    },
  } as unknown as SupabaseClient;
  const token = String(unsubscribeToken("a@example.invalid", "s1"));
  assert.equal(await unsubscribeFrom(db, token), true);
  assert.deepEqual(rpcs, [{ fn: "unsubscribe_newsletter", args: { p_token_hash: hashToken(token) } }]);
  assert.equal(await unsubscribeFrom(db, "short"), false);
  assert.equal(await unsubscribeFrom(null, token), false);
  assert.equal(rpcs.length, 1);
  assert.equal(await unsubscribeFrom(db, token, "alerts"), true);
  assert.equal(rpcs[1]?.fn, "unsubscribe_alerts"); // one list never stops the other
});

test("unsubscribe headers follow RFC 8058: one http(s) URI in angle brackets plus the one-click POST marker", () => {
  const h = unsubscribeHeaders("a@example.invalid", "s1");
  assert.deepEqual(Object.keys(h ?? {}).sort(), ["List-Unsubscribe", "List-Unsubscribe-Post"]);
  assert.match(String(h?.["List-Unsubscribe"]), /^<https?:\/\/[^<>,\s]+\/api\/unsubscribe\?token=[A-Za-z0-9_-]{43}>$/);
  assert.equal(h?.["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.notEqual(h?.["List-Unsubscribe"], unsubscribeHeaders("b@example.invalid", "s1")?.["List-Unsubscribe"]);
  assert.equal(unsubscribeHeaders("a@example.invalid", ""), null);
});
