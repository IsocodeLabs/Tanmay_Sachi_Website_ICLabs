import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewerMail, sendMail } from "./mail.ts";

test("a source failing for the first time is mailed, escaped", () => {
  const m = reviewerMail("ingest", { status: "failed", detail: { pib: { status: "failed", error: "<b>timeout</b>", previous: null }, ok: { status: "succeeded", previous: "succeeded" } } });
  assert.ok(m);
  assert.equal(m.subject, "1 scheme source stopped working");
  assert.match(m.text, /- pib: <b>timeout<\/b>/);
  assert.ok(m.html.includes("&lt;b&gt;timeout&lt;/b&gt;"));
  assert.ok(!m.text.includes("- ok"));
  assert.equal(reviewerMail("ingest", { status: "succeeded", detail: {} }), null);
});

test("a source that keeps failing sends nothing, and one that works again is mailed once", () => {
  assert.equal(reviewerMail("ingest", { status: "failed", detail: { pib: { status: "failed", error: "timeout", previous: "failed" } } }), null);
  const m = reviewerMail("ingest", { status: "succeeded", detail: { pib: { status: "succeeded", previous: "failed" } } });
  assert.equal(m?.subject, "1 scheme source working again");
  assert.match(String(m?.text), /Working again:\n\n- pib/);
  assert.equal(reviewerMail("ingest", { status: "succeeded", detail: { pib: { status: "succeeded", previous: "succeeded" } } }), null);
});

test("one run with sources going down, coming back and still failing lists each group once", () => {
  const m = reviewerMail("ingest", {
    status: "failed",
    detail: {
      fixtures: false,
      pib: { status: "failed", error: "timeout", previous: "succeeded" },
      myscheme: { status: "succeeded", previous: "failed" },
      nitiwep: { status: "failed", error: "still down", previous: "failed" },
      other: { status: "skipped", reason: "switched off" },
    },
  });
  assert.equal(m?.subject, "1 scheme source stopped working, 1 working again");
  assert.match(String(m?.text), /- pib: timeout/);
  assert.match(String(m?.text), /- myscheme/);
  assert.ok(!String(m?.text).includes("nitiwep") && !String(m?.text).includes("other"));
});

test("an error that stops the whole run is mailed when it appears and when it clears", () => {
  const failed = (previous_error?: string) => reviewerMail("ingest", { status: "failed", detail: { error: "<db> down", ...(previous_error ? { previous_error } : {}) } });
  assert.equal(failed()?.subject, "Scheme ingest run failed");
  assert.ok(failed()?.html.includes("&lt;db&gt; down"));
  assert.equal(failed("<db> down"), null);
  assert.equal(failed("other error"), null);
  assert.equal(reviewerMail("ingest", { status: "skipped", detail: { reason: "off", previous_error: "<db> down" } }), null);
  const back = reviewerMail("ingest", { status: "succeeded", detail: { previous_error: "<db> down" } });
  assert.equal(back?.subject, "Scheme ingest run working again");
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
