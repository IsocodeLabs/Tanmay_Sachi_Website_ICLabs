import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeDb } from "./fake-db.ts";
import { crossed, sweepStaleness } from "./stale.ts";

const DAY = 86_400_000;
const verified = "2026-01-01T00:00:00Z";
const at = (days: number) => Date.parse(verified) + days * DAY;

const scheme = (slug: string, verified_at = verified) => ({ id: slug, slug, verified_at, is_published: true });

/** Runs with mail set up and Postmark answering this status; returns the mails sent. */
async function withMail(status: () => number, fn: () => Promise<void>) {
  const [realFetch, env] = [globalThis.fetch, { ...process.env }];
  Object.assign(process.env, { POSTMARK_SERVER_TOKEN: "t", MAIL_FROM: "f@example.invalid", SCHEME_REVIEWER_EMAIL: "r@example.invalid" });
  const mails: string[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => (mails.push(JSON.parse(String(init.body)).TextBody), Response.json({ MessageID: "m" }, { status: status() }))) as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
    process.env = env;
  }
  return mails;
}

test("a reminder the mail provider refuses is sent by the next sweep, then not again", async () => {
  const t: Record<string, Record<string, unknown>[]> = { schemes: [scheme("loan")] };
  let status = 500;
  const mails = await withMail(() => status, async () => {
    assert.equal((await sweepStaleness(fakeDb(t), at(76))).status, "failed");
    status = 200;
    assert.equal((await sweepStaleness(fakeDb(t), at(77))).status, "succeeded");
    assert.equal((await sweepStaleness(fakeDb(t), at(78))).status, "succeeded");
  });
  assert.deepEqual(mails.map((m) => m.includes("- loan")), [true, true]);
});

test("the next sweep starts from the moment this one compared with", async () => {
  const t: Record<string, Record<string, unknown>[]> = {};
  await sweepStaleness(fakeDb(t), at(10));
  assert.equal(t.job_runs![0]!.started_at, new Date(at(10)).toISOString());
});

test("more schemes than one database answer holds are all checked", async () => {
  const t = { schemes: Array.from({ length: 1001 }, (_, i) => scheme(`s${i}`)) };
  assert.equal((await sweepStaleness(fakeDb(t), at(10))).detail.checked, 1001);
});

test("fresh before day 75", () => {
  assert.deepEqual(crossed(verified, at(74), null), { remind: false, stale: false });
});

test("reminder after day 75, stale only after day 90 (strict, like the view)", () => {
  assert.deepEqual(crossed(verified, at(75) + 1, at(74)), { remind: true, stale: false });
  assert.deepEqual(crossed(verified, at(90), at(89)), { remind: false, stale: false });
  assert.deepEqual(crossed(verified, at(90) + 1, at(89)), { remind: false, stale: true });
});

test("a threshold is reported once, on the first sweep past it", () => {
  assert.deepEqual(crossed(verified, at(92), at(91)), { remind: false, stale: false });
});

test("first sweep reports everything already past", () => {
  assert.deepEqual(crossed(verified, at(200), null), { remind: true, stale: true });
});

test("a missed sweep is caught up from the last successful one", () => {
  assert.deepEqual(crossed(verified, at(95), at(70)), { remind: true, stale: true });
});
