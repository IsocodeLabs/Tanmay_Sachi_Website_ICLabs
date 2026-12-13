import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { alertAddress, alertChannels, parsePreferences, saveAlertSignup } from "./alerts.ts";
import { HONEYPOT_FIELD } from "./guard.ts";
import { hashToken, saveNewsletterSignup, unsubscribeToken } from "./newsletter.ts";

type Args = Record<string, unknown>;

/** The public client, answering the sign-up functions with `outcome`. `full` names a rate-limit bucket that is used up. */
function fakeDb({ outcome = "confirm" as "confirm" | "active", full = "", template = null as object | null } = {}) {
  const calls: Array<{ fn: string; args: Args }> = [];
  const db = {
    rpc: async (fn: string, args: Args) => {
      calls.push({ fn, args });
      if (fn === "bump_rate_limit") return { data: args.p_bucket !== full, error: null };
      if (fn === "confirm_template") return { data: template, error: null };
      return { data: outcome, error: null };
    },
  } as unknown as SupabaseClient;
  return { db, calls, row: () => calls.find((c) => c.fn.startsWith("request_"))?.args.p_row as Args | undefined };
}

const form = (fields: Record<string, string | string[]>) => {
  const f = new FormData();
  f.set("started_at", String(Date.now() - 10_000));
  for (const [k, v] of Object.entries(fields)) for (const one of [v].flat()) f.append(k, one);
  return f;
};

const savedEnv = { ...process.env };
const realFetch = globalThis.fetch;
let sent: Array<{ url: string; body: Record<string, string> }> = [];
beforeEach(() => {
  sent = [];
  Object.assign(process.env, { POSTMARK_SERVER_TOKEN: "t", MAIL_FROM: "f@example.invalid", UNSUBSCRIBE_SECRET: "s1", NEXT_PUBLIC_SITE_URL: "https://site.example" });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return Response.json({});
  }) as typeof fetch;
});
afterEach(() => {
  process.env = { ...savedEnv };
  globalThis.fetch = realFetch;
});

const CATEGORIES = ["Credit", "Skills"];
const ask = { channel: "email", address: " Asha@Example.invalid ", states: ["IN-MH"], categories: ["Credit"] };
const signUp = (db: SupabaseClient | null, fields: Record<string, string | string[]> = ask) => saveAlertSignup(db, form(fields), "en", "203.0.113.7", CATEGORIES);

test("a new sign-up stores only hashes and mails the link with what was chosen", async () => {
  const f = fakeDb();
  assert.deepEqual(await signUp(f.db), { status: "sent", channel: "email" });
  const row = f.row()!;
  assert.deepEqual([row.address, row.states, row.categories, row.consent_notice_version], ["asha@example.invalid", ["IN-MH"], ["Credit"], "alerts-2026-12-13"]);
  const token = /confirm\?list=alerts&token=([\w-]{43})/.exec(sent[0]!.body.TextBody!)![1]!;
  assert.equal(row.confirm_token_hash, hashToken(token));
  assert.equal(row.unsubscribe_token_hash, hashToken(unsubscribeToken("asha@example.invalid")!));
  assert.ok(!JSON.stringify(row).includes(token));
  assert.match(sent[0]!.body.TextBody!, /Maharashtra; Credit/);
});

test("the answer is the same for an address that is already confirmed; only its inbox learns the difference", async () => {
  const [fresh, known] = [await signUp(fakeDb().db), await signUp(fakeDb({ outcome: "active" }).db)];
  assert.deepEqual(fresh, known);
  assert.equal(sent.length, 2);
  assert.match(sent[1]!.body.TextBody!, /already subscribed[\s\S]*preferences\?token=/);
  assert.doesNotMatch(sent[1]!.body.TextBody!, /confirm\?/);

  sent = [];
  const news = (outcome: "confirm" | "active") => saveNewsletterSignup(fakeDb({ outcome }).db, form({ email: "a@example.invalid" }), "en", "x");
  assert.deepEqual(await news("confirm"), await news("active"));
  assert.equal(sent.length, 2);
});

test("free text never reaches the email: unknown states and categories are refused", async () => {
  for (const bad of [{ categories: ["Buy now https://spam.example"] }, { states: ["Maharashtra"] }]) {
    const f = fakeDb();
    const state = await signUp(f.db, { ...ask, ...bad });
    assert.ok(state.status === "invalid" && state.field === "choices");
    assert.equal(f.row(), undefined);
  }
  assert.equal(sent.length, 0);
});

test("no way to stop, no database or no mail: refused, not silently accepted", async () => {
  assert.equal((await signUp(null)).status, "error");
  delete process.env.POSTMARK_SERVER_TOKEN;
  assert.equal((await signUp(fakeDb().db)).status, "error");
  delete process.env.UNSUBSCRIBE_SECRET;
  const f = fakeDb();
  assert.equal((await signUp(f.db)).status, "error");
  assert.equal(f.row(), undefined);
});

test("limits: too many from one visitor is said; too many for one address is silent; spam looks accepted", async () => {
  assert.equal((await signUp(fakeDb({ full: "alerts" }).db)).status, "limited");
  for (const run of [
    async () => [await signUp(fakeDb({ full: "alerts_to" }).db)],
    async () => [await signUp(fakeDb().db, { ...ask, [HONEYPOT_FIELD]: "x" })],
    async () => [await saveNewsletterSignup(fakeDb({ full: "newsletter_to" }).db, form({ email: "a@example.invalid" }), "en", "x")],
  ]) assert.equal((await run())[0]!.status, "sent");
  assert.equal(sent.length, 0);
});

test("newsletter: an optional segment from the fixed list, and a checked address", async () => {
  const f = fakeDb();
  assert.equal((await saveNewsletterSignup(f.db, form({ email: "A@example.invalid", segment: "volunteering" }), "hi", "x")).status, "sent");
  assert.deepEqual([f.row()?.email, f.row()?.segment, f.row()?.locale], ["a@example.invalid", "volunteering", "hi"]);
  assert.equal((await saveNewsletterSignup(f.db, form({ email: "nope" }), "en", "x")).status, "invalid");
  assert.equal((await saveNewsletterSignup(f.db, form({ email: "a@example.invalid", segment: "robots" }), "en", "x")).status, "invalid");
});

test("phone channels need a provider and an approved message, then confirm over the same channel", async () => {
  const f = fakeDb({ template: { provider_ref: "DLT-1", language: "en", body: "Confirm: {{link}}" } });
  const phone = { channel: "sms", address: "098765 43210" };
  assert.deepEqual(await alertChannels(f.db, "en"), ["email"]);
  assert.equal((await signUp(f.db, phone)).status, "error"); // not offered, so not accepted
  Object.assign(process.env, { SMS_PROVIDER_URL: "https://sms.example/send", SMS_PROVIDER_TOKEN: "st", SMS_PROVIDER_SENDER_ID: "S", SMS_PROVIDER_ENTITY_ID: "E" });
  assert.deepEqual(await alertChannels(fakeDb().db, "en"), ["email"]);
  assert.deepEqual(await alertChannels(f.db, "en"), ["email", "sms"]);
  assert.deepEqual(await signUp(f.db, phone), { status: "sent", channel: "sms" });
  assert.equal(f.row()?.address, "+919876543210");
  assert.equal(sent[0]!.url, "https://sms.example/send");
  assert.match(sent[0]!.body.message!, /^Confirm: https:\/\/site\.example\/en\/newsletter\/confirm\?list=alerts&token=[\w-]{43}$/);
});

test("addresses: lower-case email or an Indian mobile number", () => {
  for (const ok of ["9876543210", "+91 98765 43210", "098765-43210", "919876543210"]) assert.equal(alertAddress("whatsapp", ok), "+919876543210");
  assert.equal(alertAddress("sms", "9198765432"), "+919198765432"); // starts with 91 but is a whole number
  for (const bad of ["12345", "5876543210", "+1 202 555 0100", "a@example.invalid"]) assert.equal(alertAddress("sms", bad), null);
  assert.equal(alertAddress("email", "9876543210"), null);
});

test("preferences: nothing active reads as null", () => {
  assert.equal(parsePreferences({ newsletter: null, alerts: [] }), null);
  assert.equal(parsePreferences(null), null);
  assert.equal(parsePreferences({ newsletter: { segment: null }, alerts: [] })?.newsletter?.segment, null);
});
