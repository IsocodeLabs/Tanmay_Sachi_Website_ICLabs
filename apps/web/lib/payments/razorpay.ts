/*
 * Razorpay Standard Checkout (WP2): the server creates an order (a one-off gift)
 * or a subscription (monthly) for a saved donation intent; the browser opens
 * Checkout with the public key id. The intent id travels in the notes, and the
 * webhook (0022) links the payment back to it. Server-only: holds the key secret.
 */

const API = "https://api.razorpay.com/v1";

type Keys = { keyId: string; keySecret: string; publicKeyId: string };

/** This environment's Razorpay keys, or null while online payments are not set up. */
export function razorpayKeys(env: Record<string, string | undefined> = process.env): Keys | null {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret, NEXT_PUBLIC_RAZORPAY_KEY_ID: publicKeyId } = env;
  return keyId && keySecret && publicKeyId ? { keyId, keySecret, publicKeyId } : null;
}

/**
 * Whether Razorpay itself reports this gift's refund to the webhook (0022), so a
 * refund typed in by a person would be counted twice. An offline gift has no payment id.
 */
export const refundArrives = (paymentId: string | null, env?: Record<string, string | undefined>): boolean => Boolean(paymentId && razorpayKeys(env));

/** A POST to the Razorpay API with basic auth. */
export function razorpayRequest(keys: Keys, path: string, body: object): [string, RequestInit] {
  const auth = Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString("base64");
  return [
    `${API}/${path}`,
    {
      method: "POST",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    },
  ];
}

export type Intent = { id: string; amountPaise: number; frequency: string };
export type CheckoutRef = { orderId: string } | { subscriptionId: string };

/** The API calls for one intent, in order; each later body may use the id the previous call returned. */
export function checkoutCalls(intent: Intent): Array<{ path: string; body: (previousId: string) => object }> {
  const notes = { intent_id: intent.id };
  if (intent.frequency !== "monthly") {
    return [{ path: "orders", body: () => ({ amount: intent.amountPaise, currency: "INR", receipt: intent.id, notes }) }];
  }
  return [
    // shortcut: a new plan per monthly gift, since plan ids per amount are not known yet; reuse plans by amount once the tiers are fixed.
    {
      path: "plans",
      body: () => ({ period: "monthly", interval: 1, item: { name: "Monthly gift", amount: intent.amountPaise, currency: "INR" }, notes }),
    },
    // shortcut: 120 charges (ten years) as Razorpay needs a count; revisit if UPI Autopay mandates need a shorter term.
    { path: "subscriptions", body: (planId) => ({ plan_id: planId, total_count: 120, customer_notify: 1, notes }) },
  ];
}

/** Creates the order or subscription for an intent; null if Razorpay refused or could not be reached. */
export async function createCheckout(keys: Keys, intent: Intent, fetchFn: typeof fetch = fetch): Promise<CheckoutRef | null> {
  const calls = checkoutCalls(intent);
  let id = "";
  for (const call of calls) {
    try {
      const res = await fetchFn(...razorpayRequest(keys, call.path, call.body(id)));
      if (!res.ok) {
        console.error("razorpay request failed", call.path, res.status);
        return null;
      }
      id = String(((await res.json()) as { id?: unknown }).id ?? "");
    } catch {
      console.error("razorpay request failed", call.path);
      return null;
    }
    if (!id) return null;
  }
  return intent.frequency === "monthly" ? { subscriptionId: id } : { orderId: id };
}
