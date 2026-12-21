import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { answerChallenge, receiveNotification } from "./whatsapp.ts";

// What the database does with a call (signature, replays, order, batches, bad bodies) is in supabase/tests/0031.

const URL_ = "https://site.example/api/whatsapp/webhook";
const savedEnv = { ...process.env };
const realError = console.error;
let logged: unknown[] = [];
beforeEach(() => {
  process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "verify-1";
  logged = [];
  console.error = (...args: unknown[]) => void logged.push(...args);
});
afterEach(() => {
  process.env = { ...savedEnv };
  console.error = realError;
});

function fakeDb(result: { data?: string; error?: { code: string; message: string } }) {
  const calls: Array<[string, Record<string, string>]> = [];
  const db = { rpc: async (fn: string, args: Record<string, string>) => (calls.push([fn, args]), { data: result.data ?? null, error: result.error ?? null }) };
  return { db: db as unknown as SupabaseClient, calls };
}
const challenge = (query: string) => answerChallenge(new Request(`${URL_}?${query}`));
const post = (body: string, headers: Record<string, string> = { "X-Hub-Signature-256": "sha256=ab" }) => new Request(URL_, { method: "POST", body, headers });

test("the address does not exist until its token is set", async () => {
  delete process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  const { db, calls } = fakeDb({ data: "accepted" });
  assert.equal(challenge("hub.mode=subscribe&hub.verify_token=&hub.challenge=1").status, 404);
  assert.equal((await receiveNotification(db, post("{}"))).status, 404);
  assert.equal(calls.length, 0);
});

test("the challenge is repeated only to a caller that knows the token", async () => {
  const ok = challenge("hub.mode=subscribe&hub.verify_token=verify-1&hub.challenge=1158201444");
  assert.deepEqual([ok.status, await ok.text()], [200, "1158201444"]);
  assert.match(ok.headers.get("content-type") ?? "", /^text\/plain/);
  for (const query of ["hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1", "hub.mode=subscribe&hub.challenge=1", "hub.verify_token=verify-1&hub.challenge=1", ""]) {
    const no = challenge(query);
    assert.deepEqual([no.status, await no.text()], [401, ""], query);
  }
});

test("the body reaches the database exactly as signed", async () => {
  const body = '{ "entry": [],\n "x": "\\u0928\\/" , "y": "न" }';
  const { db, calls } = fakeDb({ data: "accepted" });
  assert.equal((await receiveNotification(db, post(body))).status, 200);
  assert.deepEqual(calls, [["record_whatsapp_event", { p_body: body, p_signature: "sha256=ab" }]]);
});

test("unsigned and oversized calls are refused before the database", async () => {
  const { db, calls } = fakeDb({ data: "accepted" });
  assert.equal((await receiveNotification(db, post("{}", {}))).status, 401);
  assert.equal((await receiveNotification(db, post("x".repeat(4_000_001)))).status, 413);
  assert.equal(calls.length, 0);
  assert.equal((await receiveNotification(null, post("{}"))).status, 503);
});

test("Meta is told to stop, or to try again", async () => {
  for (const [data, status] of [["accepted", 200], ["malformed", 200], ["bad_signature", 401], ["early", 503]] as const) {
    assert.equal((await receiveNotification(fakeDb({ data }).db, post("{}"))).status, status, data);
  }
});

test("a database error is retried, and the log holds only its code", async () => {
  const { db } = fakeDb({ error: { code: "57014", message: "919876543210 STOP" } });
  assert.equal((await receiveNotification(db, post('{"from":"919876543210"}'))).status, 500);
  assert.deepEqual(logged, ["whatsapp webhook failed", "57014"]);
});
