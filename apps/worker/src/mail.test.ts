import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewerMail, sendMail } from "./mail.ts";

test("a failed ingest run lists the failing sources, escaped", () => {
  const m = reviewerMail("ingest", { status: "failed", detail: { pib: { status: "failed", error: "<b>timeout</b>" }, ok: { status: "succeeded" } } });
  assert.ok(m);
  assert.match(m.text, /- pib: <b>timeout<\/b>/);
  assert.ok(m.html.includes("&lt;b&gt;timeout&lt;/b&gt;"));
  assert.ok(!m.text.includes("- ok"));
  assert.equal(reviewerMail("ingest", { status: "succeeded", detail: {} }), null);
});

test("the staleness sweep mails the day-75 slugs, and nothing when there are none", () => {
  const m = reviewerMail("staleness", { status: "succeeded", detail: { remind: ["pm-awas", "ujjwala"] } });
  assert.equal(m?.subject, "2 schemes due for re-verification");
  assert.match(String(m?.text), /- pm-awas\n\n- ujjwala/);
  assert.equal(reviewerMail("staleness", { status: "succeeded", detail: { remind: [] } }), null);
});

test("sendMail skips cleanly without configuration", async () => {
  const saved = process.env.POSTMARK_SERVER_TOKEN;
  delete process.env.POSTMARK_SERVER_TOKEN;
  try {
    assert.deepEqual(await sendMail({ to: "r@example.invalid", subject: "s", html: "h", text: "t" }), { skipped: true });
  } finally {
    if (saved !== undefined) process.env.POSTMARK_SERVER_TOKEN = saved;
  }
});
