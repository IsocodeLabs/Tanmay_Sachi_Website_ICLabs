import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveCallback } from "./callback.ts";
import { HONEYPOT_FIELD } from "./client.ts";

function fakeDb({ allowed = true, fails = false, route = { data: null, error: null } as { data: string | null; error: { code: string } | null } } = {}) {
  const rows: Record<string, unknown>[] = [];
  const db = {
    rpc: async (fn: string, args: Record<string, unknown>) =>
      fn === "enquiry_notify_email" && args.p_type === "scheme_help" ? route : { data: allowed, error: null },
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        rows.push(row);
        return { error: fails ? { code: "23514" } : null };
      },
    }),
  };
  return { db: db as unknown as SupabaseClient, rows };
}

const good = { name: "Asha Devi", phone: "+91 90000 00000", callback_time: "evening", enquiry_type: "scheme_help" };
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  f.set("waited", "1");
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

test("a callback is a lead with a time and no invented message", async () => {
  const { db, rows } = fakeDb();
  assert.deepEqual(await saveCallback(db, form(good), "hi", "x"), { status: "sent" });
  assert.equal(rows.length, 1);
  const { consent_notice_version, ...row } = rows[0] ?? {};
  assert.deepEqual(row, { ...good, source_page: "/hi/callback", locale: "hi" });
  assert.ok(consent_notice_version);
});

test("a missing name or a number nobody could ring is refused and the values come back", async () => {
  const { db, rows } = fakeDb();
  for (const phone of ["", "12345", "call me", "9000000000000000"]) {
    const state = await saveCallback(db, form({ ...good, name: " ", phone }), "en", "x");
    assert.ok(state.status === "invalid" && state.fields.join() === "name,phone" && state.values.enquiry_type === "scheme_help", phone);
  }
  // A tampered choice is an error, not a blank "invalid" message.
  assert.equal((await saveCallback(db, form({ ...good, callback_time: "midnight" }), "en", "x")).status, "error");
  assert.equal(rows.length, 0);
});

test("spam looks accepted, over the limit is told so, and neither is saved", async () => {
  const { db, rows } = fakeDb();
  assert.equal((await saveCallback(db, form({ ...good, [HONEYPOT_FIELD]: "x" }), "en", "x")).status, "sent");
  assert.equal(rows.length, 0);
  const limited = fakeDb({ allowed: false });
  assert.equal((await saveCallback(limited.db, form(good), "en", "x")).status, "limited");
  assert.equal(limited.rows.length, 0);
});

test("the notice goes to the person chosen for the type, else to the shared address, and never costs the save", async () => {
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  const sentTo: string[] = [];
  let refused = "";
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const to = JSON.parse(String(init.body)).To;
    sentTo.push(to);
    if (refused === "all") throw new Error("down");
    return new Response("{}", { status: to === refused ? 422 : 200 });
  }) as typeof fetch;
  try {
    Object.assign(process.env, { POSTMARK_SERVER_TOKEN: "test-token", MAIL_FROM: "from@example.invalid", STAFF_NOTIFY_EMAIL: "shared@example.invalid" });
    const chosen = { data: "chosen@example.invalid", error: null };
    // Chosen; nobody chosen; migration 0043 not applied yet.
    for (const route of [chosen, { data: null, error: null }, { data: null, error: { code: "PGRST202" } }]) {
      assert.deepEqual(await saveCallback(fakeDb({ route }).db, form(good), "en", "x"), { status: "sent" });
    }
    assert.deepEqual(sentTo.splice(0), ["chosen@example.invalid", "shared@example.invalid", "shared@example.invalid"]);
    // Their address is refused: the shared one is told instead.
    refused = "chosen@example.invalid";
    assert.deepEqual(await saveCallback(fakeDb({ route: chosen }).db, form(good), "en", "x"), { status: "sent" });
    assert.deepEqual(sentTo.splice(0), ["chosen@example.invalid", "shared@example.invalid"]);
    refused = "all";
    const down = fakeDb({ route: chosen });
    assert.deepEqual(await saveCallback(down.db, form(good), "en", "x"), { status: "sent" });
    assert.equal(down.rows.length, 1);
  } finally {
    process.env = saved;
    globalThis.fetch = realFetch;
  }
});

test("a failed save says so and keeps what was typed", async () => {
  const state = await saveCallback(fakeDb({ fails: true }).db, form(good), "en", "x");
  assert.ok(state.status === "error" && state.values?.phone === good.phone);
  assert.equal((await saveCallback(null, form(good), "en", "x")).status, "error");
});
