import assert from "node:assert/strict";
import { test } from "node:test";
import { checkoutCalls, createCheckout, razorpayKeys, razorpayRequest, refundArrives } from "./razorpay.ts";

const keys = { keyId: "rzp_test_k", keySecret: "s3cret", publicKeyId: "rzp_test_k" };
const intent = { id: "00000000-0000-4000-8000-000000000001", amountPaise: 250000, frequency: "once" };

/** Records each request and answers with the next queued response. */
function fakeFetch(responses: Array<{ ok: boolean; status?: number; id?: string }>) {
  const calls: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) });
    const r = responses.shift() ?? { ok: false, status: 500 };
    return { ok: r.ok, status: r.status ?? 200, json: async () => ({ id: r.id }) };
  }) as unknown as typeof fetch;
  return { fn, calls };
}

test("payments are off unless all three key names are set", () => {
  assert.equal(razorpayKeys({}), null);
  assert.equal(razorpayKeys({ RAZORPAY_KEY_ID: "a", RAZORPAY_KEY_SECRET: "b" }), null);
  assert.deepEqual(razorpayKeys({ RAZORPAY_KEY_ID: "a", RAZORPAY_KEY_SECRET: "b", NEXT_PUBLIC_RAZORPAY_KEY_ID: "a" }), {
    keyId: "a",
    keySecret: "b",
    publicKeyId: "a",
  });
});

test("a refund is typed in by hand only when Razorpay will not report it", () => {
  const on = { RAZORPAY_KEY_ID: "a", RAZORPAY_KEY_SECRET: "b", NEXT_PUBLIC_RAZORPAY_KEY_ID: "a" };
  assert.equal(refundArrives("pay_1", on), true);
  assert.equal(refundArrives(null, on), false); // a cheque
  assert.equal(refundArrives("pay_1", {}), false);
});

test("a one-off gift creates an order in paise with basic auth and the intent in the notes", async () => {
  const { fn, calls } = fakeFetch([{ ok: true, id: "order_1" }]);
  assert.deepEqual(await createCheckout(keys, intent, fn), { orderId: "order_1" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://api.razorpay.com/v1/orders");
  assert.equal(calls[0]?.init.method, "POST");
  const headers = calls[0]?.init.headers as Record<string, string>;
  assert.equal(headers.authorization, `Basic ${Buffer.from("rzp_test_k:s3cret").toString("base64")}`);
  assert.deepEqual(calls[0]?.body, { amount: 250000, currency: "INR", receipt: intent.id, notes: { intent_id: intent.id } });
});

test("a monthly gift creates a plan, then a subscription on that plan", async () => {
  const { fn, calls } = fakeFetch([{ ok: true, id: "plan_1" }, { ok: true, id: "sub_1" }]);
  assert.deepEqual(await createCheckout(keys, { ...intent, frequency: "monthly" }, fn), { subscriptionId: "sub_1" });
  assert.deepEqual(calls.map((c) => c.url.split("/").pop()), ["plans", "subscriptions"]);
  assert.deepEqual(calls[0]?.body.item, { name: "Monthly gift", amount: 250000, currency: "INR" });
  assert.equal(calls[1]?.body.plan_id, "plan_1");
  assert.deepEqual(calls[1]?.body.notes, { intent_id: intent.id });
});

test("a refused or unreachable Razorpay gives null, never a half-made checkout", async () => {
  assert.equal(await createCheckout(keys, intent, fakeFetch([{ ok: false, status: 401 }]).fn), null);
  const monthly = fakeFetch([{ ok: true, id: "plan_1" }, { ok: false, status: 400 }]);
  assert.equal(await createCheckout(keys, { ...intent, frequency: "monthly" }, monthly.fn), null);
  const down = (async () => {
    throw new Error("network");
  }) as unknown as typeof fetch;
  assert.equal(await createCheckout(keys, intent, down), null);
});

test("every request is a no-store JSON POST, so a key-bearing response is never cached", () => {
  const [url, init] = razorpayRequest(keys, "orders", { amount: 1 });
  assert.equal(url, "https://api.razorpay.com/v1/orders");
  assert.equal(init.cache, "no-store");
  assert.equal((init.headers as Record<string, string>)["content-type"], "application/json");
  assert.equal(init.body, JSON.stringify({ amount: 1 }));
});

test("only 'monthly' makes a subscription; any other frequency is a one-off order for the exact paise", () => {
  for (const frequency of ["once", "yearly", "", "MONTHLY"]) {
    const calls = checkoutCalls({ ...intent, frequency });
    assert.deepEqual(calls.map((c) => c.path), ["orders"]);
    assert.equal((calls[0]?.body("") as { amount: number }).amount, 250000);
  }
  const sub = checkoutCalls({ ...intent, frequency: "monthly" })[1]?.body("plan_9") as Record<string, unknown>;
  assert.deepEqual([sub.plan_id, sub.total_count, sub.customer_notify], ["plan_9", 120, 1]);
});

test("a 200 without an id is a failure, never an empty checkout", async () => {
  assert.equal(await createCheckout(keys, intent, fakeFetch([{ ok: true }]).fn), null);
  const monthly = fakeFetch([{ ok: true }, { ok: true, id: "sub_1" }]);
  assert.equal(await createCheckout(keys, { ...intent, frequency: "monthly" }, monthly.fn), null);
  assert.equal(monthly.calls.length, 1); // no subscription on a plan that has no id
});
