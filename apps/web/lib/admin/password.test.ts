import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { changePassword, codeProblem, readEmailLink, signInProblem } from "./password.ts";
import { requestPasswordReset } from "./password-reset.ts";

const GOOD = "correct horse battery";

/** Records the order of calls to Supabase Auth, and refuses with the given error codes. */
function fakeAuth(refuse: { code?: string; update?: string } = {}) {
  const calls: unknown[] = [];
  const answer = (code?: string) => ({ data: null, error: code ? { code } : null });
  const auth = {
    mfa: { challengeAndVerify: async (a: unknown) => (calls.push(a), answer(refuse.code)) },
    updateUser: async (a: unknown) => (calls.push(a), answer(refuse.update)),
  };
  return { auth: auth as unknown as SupabaseClient["auth"], calls };
}

test("an emailed link is read only when it is whole and of a kind we send", () => {
  assert.deepEqual(readEmailLink("#token_hash=abc&type=invite"), { token_hash: "abc", type: "invite" });
  assert.deepEqual(readEmailLink("#token_hash=abc&type=recovery"), { token_hash: "abc", type: "recovery" });
  for (const hash of ["", "#", "#type=recovery", "#token_hash=&type=invite", "#token_hash=abc", "#token_hash=abc&type=email_change"]) assert.equal(readEmailLink(hash), null);
});

test("with an authenticator set up, the code is checked before the password is changed", async () => {
  const { auth, calls } = fakeAuth();
  assert.equal(await changePassword(auth, GOOD, "factor-1", "123 456"), null);
  assert.deepEqual(calls, [{ factorId: "factor-1", code: "123456" }, { password: GOOD }]);
});

test("a wrong code never changes the password", async () => {
  const { auth, calls } = fakeAuth({ code: "mfa_verification_failed" });
  assert.equal((await changePassword(auth, GOOD, "factor-1", "000000"))?.field, "code");
  assert.equal(calls.length, 1);
});

test("only a refused or missing code is blamed on the code, not a session that another device ended", async () => {
  assert.equal((await changePassword(fakeAuth({ code: "validation_failed" }).auth, GOOD, "factor-1", ""))?.field, "code");
  for (const code of ["session_not_found", "unexpected_failure"]) {
    const { auth, calls } = fakeAuth({ code });
    assert.equal((await changePassword(auth, GOOD, "factor-1", "123456"))?.field, null);
    assert.equal(calls.length, 1);
  }
});

test("a sign-in that never reached Supabase is not blamed on the password or the code", () => {
  for (const status of [undefined, 0, 429, 500, 503]) assert.equal(signInProblem({ status }).field, null);
  for (const status of [400, 422]) assert.equal(signInProblem({ status }).field, "password");
  assert.equal(codeProblem({ code: "mfa_verification_failed" })?.field, "code");
  assert.equal(codeProblem({}), null);
});

test("a new account without an authenticator only sets its password", async () => {
  const { auth, calls } = fakeAuth();
  assert.equal(await changePassword(auth, GOOD, null, ""), null);
  assert.deepEqual(calls, [{ password: GOOD }]);
});

test("a password too short or too long is refused before anything is sent", async () => {
  const { auth, calls } = fakeAuth();
  for (const password of ["", "elevenchars", "x".repeat(73), "क".repeat(25)]) assert.equal((await changePassword(auth, password, "factor-1", "123456"))?.field, "password");
  assert.deepEqual(calls, []);
});

test("Supabase's refusals are explained at the password field", async () => {
  for (const update of ["same_password", "weak_password"]) assert.equal((await changePassword(fakeAuth({ update }).auth, GOOD, null, ""))?.field, "password");
  assert.equal((await changePassword(fakeAuth({ update: "insufficient_aal" }).auth, GOOD, null, ""))?.field, null);
});

/** `full` names the counters that are used up; `mail` is how Supabase answers the reset call. */
function fakeDb(full: string[] = [], mail: () => Promise<{ error: { code: string } | null }> = async () => ({ error: null })) {
  const sent: unknown[][] = [];
  const db = {
    rpc: async (_fn: string, args: { p_bucket: string }) => ({ data: !full.includes(args.p_bucket), error: null }),
    auth: { resetPasswordForEmail: (...args: unknown[]) => (sent.push(args), mail()) },
  };
  return { db: db as unknown as SupabaseClient, sent };
}

test("a reset request answers the same, however Supabase answers and however long it takes", async (t) => {
  t.mock.method(console, "error", () => {});
  const answers = [
    async () => ({ error: null }),
    async () => ({ error: { code: "over_email_send_rate_limit" } }),
    () => Promise.reject(new Error("network")),
    () => new Promise<never>(() => {}),
  ];
  for (const mail of answers) {
    const { db, sent } = fakeDb([], mail);
    assert.deepEqual(await requestPasswordReset(db, " Staff@Example.org ", "203.0.113.1", 5), { status: "sent" });
    // No redirect address goes along, so there is none to abuse.
    assert.deepEqual(sent, [["staff@example.org"]]);
  }
});

test("reset requests are limited per visitor, and silently per address", async () => {
  const visitor = fakeDb(["password_reset"]);
  assert.equal((await requestPasswordReset(visitor.db, "staff@example.org", "203.0.113.1", 5)).status, "limited");
  const address = fakeDb(["password_reset_to"]);
  assert.equal((await requestPasswordReset(address.db, "staff@example.org", "203.0.113.1", 5)).status, "sent");
  assert.deepEqual([visitor.sent, address.sent], [[], []]);
});

test("something that is not an address is sent back, and without a database nothing is promised", async () => {
  assert.equal((await requestPasswordReset(fakeDb().db, "staff", "", 5)).status, "invalid");
  assert.equal((await requestPasswordReset(null, "staff@example.org", "", 5)).status, "error");
});
