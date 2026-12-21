import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { paymentPageUrl, saveDonationIntent } from "./donation.ts";
import { enquirySchema } from "./enquiry.ts";
import { saveArticleFeedback } from "./feedback.ts";
import { HONEYPOT_FIELD, clientIp, looksLikeSpam } from "./guard.ts";
import { hashToken, newsletterRow } from "./newsletter.ts";

type Row = Record<string, unknown>;

/** A stand-in for the public Supabase client: records inserts and rate-limit calls. */
function fakeDb(opts: { allowed?: boolean; rpcFails?: boolean; article?: { id: string } | null; failSignup?: boolean; failInsert?: Record<string, string> } = {}) {
  const inserts: Array<{ table: string; row: Row }> = [];
  const rpcs: Row[] = [];
  const signups: Row[] = [];
  const query = {
    select: () => query,
    eq: () => query,
    limit: () => query,
    maybeSingle: async () => ({ data: opts.article === undefined ? { id: "art-1" } : opts.article, error: null }),
  };
  const db = {
    rpc: async (fn: string, args: Row) => {
      if (fn === "request_newsletter") {
        signups.push(args.p_row as Row);
        return opts.failSignup ? { data: null, error: { code: "42501" } } : { data: "confirm", error: null };
      }
      rpcs.push(args);
      return opts.rpcFails ? { data: null, error: { code: "42883" } } : { data: opts.allowed ?? true, error: null };
    },
    from: (table: string) => ({
      ...query,
      insert: async (row: Row) => {
        inserts.push({ table, row });
        const code = opts.failInsert?.[table];
        return { error: code ? { code } : null };
      },
    }),
  };
  return { db: db as unknown as SupabaseClient, inserts, rpcs, signups };
}

const form = (fields: Record<string, string>, waited = "1") => {
  const f = new FormData();
  f.set("waited", waited);
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

const gift = {
  designation: "learning",
  amount: "₹2,500",
  frequency: "monthly",
  name: "Asha Devi",
  email: "asha@example.invalid",
  address: "12 Main Road, Jaipur",
};

test("spam checks: honeypot, too fast, missing field", () => {
  assert.equal(looksLikeSpam(form({})), false);
  assert.equal(looksLikeSpam(form({ [HONEYPOT_FIELD]: "x" })), true);
  assert.equal(looksLikeSpam(form({}, "")), true);
  assert.equal(looksLikeSpam(new FormData()), true);
});

test("client address is the entry before the hosting proxy's own; IPv6 counts by network", () => {
  assert.equal(clientIp("203.0.113.7,66.249.82.67"), "203.0.113.7");
  assert.equal(clientIp("2001:db8:1:2::a8:4c,66.249.82.67"), clientIp("2001:db8:1:2:9:9:9:9,192.178.14.7"));
  assert.equal(clientIp("203.0.113.7"), "203.0.113.7");
  assert.equal(clientIp(null), "");
});

test("an enquiry needs an email address or a real phone number", () => {
  const enquiry = { enquiry_type: "other", name: "Test", organisation: "", email: "", message: "Hello" };
  assert.equal(enquirySchema.safeParse({ ...enquiry, phone: "abc" }).error?.issues[0]?.message, "contact");
  assert.equal(enquirySchema.safeParse({ ...enquiry, phone: "" }).error?.issues[0]?.message, "contact");
  assert.equal(enquirySchema.safeParse({ ...enquiry, phone: "+91 98765 43210" }).success, true);
});

test("payment page only for an https URL", () => {
  assert.equal(paymentPageUrl("https://pages.razorpay.com/x"), "https://pages.razorpay.com/x");
  assert.equal(paymentPageUrl("http://pages.razorpay.com/x"), null);
  assert.equal(paymentPageUrl("not a url"), null);
  assert.equal(paymentPageUrl(""), null);
});

test("newsletter row stores only a hash of the token, with an expiry", () => {
  const { token, row } = newsletterRow("a@example.invalid", "en", "v1", 0);
  assert.equal(row.confirm_token_hash, hashToken(token));
  assert.match(row.confirm_token_hash, /^[0-9a-f]{64}$/);
  assert.ok(!Object.values(row).includes(token));
  assert.equal(row.token_expires_at, new Date(7 * 24 * 60 * 60 * 1000).toISOString());
});

test("a gift is saved in paise, without PAN, and the rate limit sees only a hash", async () => {
  const { db, inserts, rpcs } = fakeDb();
  const state = await saveDonationIntent(db, form({ ...gift, pan: "ABCDE1234F" }), "en", "203.0.113.7");
  assert.equal(inserts.length, 1);
  const row = inserts[0]?.row ?? {};
  // The intent names its own id, so checkout and the thanks page can refer to it.
  assert.match(String(row.id), /^[0-9a-f-]{36}$/);
  assert.deepEqual(state, { status: "saved", intent: { id: row.id, amountPaise: 250000, frequency: "monthly" } });
  assert.equal(inserts[0]?.table, "donation_intents");
  assert.equal(row.amount_paise, 250000);
  assert.equal(row.designation, "learning");
  assert.equal(row.frequency, "monthly");
  assert.equal(row.marketing_consent, false);
  assert.equal(row.locale, "en");
  assert.ok(typeof row.consent_notice_version === "string");
  assert.ok(!JSON.stringify(row).includes("ABCDE1234F"));
  assert.equal(rpcs[0]?.p_bucket, "give");
  assert.match(String(rpcs[0]?.p_key_hash), /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(rpcs).includes("203.0.113.7"));
});

test("a gift for a project records the published project found by its web address, never an id from the visitor", async () => {
  const live = fakeDb({ article: { id: "proj-1" } });
  const sent = { ...gift, designation: "specific_project", project: "digital-skills", project_id: "someone-elses" };
  assert.equal((await saveDonationIntent(live.db, form(sent), "en", "x")).status, "saved");
  assert.equal(live.inserts[0]?.row.project_id, "proj-1");
  assert.ok(!("project" in (live.inserts[0]?.row ?? {})));

  const general = fakeDb({ article: { id: "proj-1" } });
  await saveDonationIntent(general.db, form({ ...gift, project_id: "someone-elses" }), "en", "x");
  assert.equal(general.inserts[0]?.row.project_id, null);

  // Withdrawn meanwhile, or never a web address at all: nothing is saved.
  const gone = fakeDb({ article: null });
  for (const project of ["digital-skills", "Not A Slug"]) {
    const state = await saveDonationIntent(gone.db, form({ ...sent, project }), "en", "x");
    assert.ok(state.status === "invalid" && state.fields.includes("project") && state.values.name === gift.name);
  }
  assert.equal(gone.inserts.length, 0);
});

test("ticking 'one email a month' also asks for the newsletter; the gift is saved even if that fails", async () => {
  const { db, inserts, signups } = fakeDb({ failSignup: true });
  const state = await saveDonationIntent(db, form({ ...gift, amount: "1200.50", marketing: "on" }), "hi", "x");
  assert.equal(state.status, "saved");
  assert.equal(inserts[0]?.row.amount_paise, 120050);
  assert.equal(inserts[0]?.row.marketing_consent, true);
  assert.equal(inserts.length, 1);
  assert.equal(signups[0]?.email, gift.email);
  assert.equal(signups[0]?.locale, "hi");
  assert.equal(signups[0]?.confirmed_at, undefined);
});

test("the limit on mails to one inbox does not depend on how the address is typed", async () => {
  const { db, rpcs } = fakeDb();
  for (const email of ["asha@example.invalid", "Asha@Example.INVALID"]) await saveDonationIntent(db, form({ ...gift, email, marketing: "on" }), "en", "x");
  const keys = rpcs.filter((r) => r.p_bucket === "newsletter_to").map((r) => r.p_key_hash);
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
});

test("an invalid gift writes nothing and hands back what was typed", async () => {
  const { db, inserts } = fakeDb();
  const state = await saveDonationIntent(db, form({ ...gift, amount: "Other", email: "nope", address: " " }), "en", "x");
  const tiny = await saveDonationIntent(db, form({ ...gift, amount: "0.50" }), "en", "x");
  assert.ok(tiny.status === "invalid" && tiny.fields.includes("amount"));
  assert.equal(state.status, "invalid");
  assert.ok(state.status === "invalid" && state.fields.includes("amount") && state.fields.includes("email") && state.fields.includes("address"));
  assert.ok(state.status === "invalid" && state.values.name === gift.name);
  assert.equal(inserts.length, 0);
});

test("over the limit: nothing written; spam: nothing written but looks accepted", async () => {
  const limited = fakeDb({ allowed: false });
  assert.equal((await saveDonationIntent(limited.db, form(gift), "en", "x")).status, "limited");
  assert.equal(limited.inserts.length, 0);

  const spam = fakeDb();
  assert.deepEqual(await saveDonationIntent(spam.db, form({ ...gift, [HONEYPOT_FIELD]: "x" }), "en", "x"), { status: "saved" });
  assert.equal(spam.inserts.length, 0);
  assert.equal(spam.rpcs.length, 0);
});

test("a failing rate-limit check does not block the form; a failing insert keeps the values", async () => {
  const open = fakeDb({ rpcFails: true });
  assert.equal((await saveDonationIntent(open.db, form(gift), "en", "x")).status, "saved");

  const broken = fakeDb({ failInsert: { donation_intents: "23514" } });
  const state = await saveDonationIntent(broken.db, form(gift), "en", "x");
  assert.ok(state.status === "error" && state.values?.email === gift.email);
  assert.equal(await saveDonationIntent(null, form(gift), "en", "x").then((s) => s.status), "error");
});

test("article feedback: yes, partly, no; unpublished article refused", async () => {
  const { db, inserts } = fakeDb();
  for (const answer of ["yes", "partly", "no"]) {
    assert.deepEqual(await saveArticleFeedback(db, form({ slug: "a-guide", answer }), "en", "x"), { status: "sent" });
  }
  assert.deepEqual(
    inserts.map((i) => [i.table, i.row.helpful, i.row.comment, i.row.article_id]),
    [
      ["article_feedback", true, null, "art-1"],
      ["article_feedback", false, "partly", "art-1"],
      ["article_feedback", false, null, "art-1"],
    ],
  );

  const missing = fakeDb({ article: null });
  assert.equal((await saveArticleFeedback(missing.db, form({ slug: "a-guide", answer: "yes" }), "en", "x")).status, "error");
  assert.equal(missing.inserts.length, 0);

  const bad = fakeDb();
  assert.equal((await saveArticleFeedback(bad.db, form({ slug: "a-guide", answer: "maybe" }), "en", "x")).status, "error");
  assert.equal((await saveArticleFeedback(fakeDb({ allowed: false }).db, form({ slug: "a-guide", answer: "yes" }), "en", "x")).status, "limited");
});
