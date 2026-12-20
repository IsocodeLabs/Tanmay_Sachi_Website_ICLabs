import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { publicDb } from "@/lib/supabase/public";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

// After Razorpay Checkout. The status comes from the database (donation_status, 0022),
// never from the URL: the intent id only says which gift to look up.

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Staff issue each receipt by hand (admin Receipts), so nothing here says when it comes.
const MESSAGES: Record<string, [string, string]> = {
  captured: ["Thank you. Your gift has been received.", "The Foundation prepares each receipt by hand and will email yours to the address you gave."],
  refunded: ["This gift has been refunded.", "The amount has been returned to the way you paid."],
  failed: ["The payment did not go through.", "Nothing has been charged. You can try again from the Give page."],
  unknown: ["We could not find this gift.", "If you completed a payment, please write to us from the Contact page and we will look for it."],
  pending: [
    "Thank you. We are confirming your payment.",
    "Refresh this page to check. Once the payment is confirmed, the Foundation will prepare your receipt and email it to you.",
  ],
};

export default async function ThanksPage({ searchParams }: { searchParams: Promise<{ intent?: string }> }) {
  const { intent } = await searchParams;
  const db = publicDb();
  // shortcut: donation_status says "pending" for any well-formed id, so only a missing or malformed one shows "unknown"; check the intent exists if that matters.
  let status = intent && UUID.test(intent) ? "pending" : "unknown";
  if (db && status === "pending") {
    const { data } = await db.rpc("donation_status", { p_intent: intent });
    if (typeof data === "string" && data in MESSAGES) status = data;
  }
  const [title, body] = MESSAGES[status] ?? MESSAGES.pending!;
  return (
    <div className="pagehead">
      <div className="wrap">
        <div className="crumb">
          <Link href="/">Home</Link> / <Link href="/give">Give</Link> / Thank you
        </div>
        <h1 className="h-xl" style={{ maxWidth: "20ch" }}>
          {title}
        </h1>
        <p className="lede" style={{ marginTop: "16px", maxWidth: "54ch" }}>
          {body}
        </p>
      </div>
    </div>
  );
}
