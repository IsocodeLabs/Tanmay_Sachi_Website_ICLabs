import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { publicDb } from "@/lib/supabase/public";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

// After Razorpay Checkout. The status comes from the database (donation_status, 0022),
// never from the URL: the intent id only says which gift to look up.

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ intent?: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: "Thanks" });
  return { title: t("crumb"), robots: { index: false } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Staff issue each receipt by hand (admin Receipts), so no message may say when it comes.
/** What donation_status answers, and "unknown"; messages Thanks holds the words for each. */
const STATUSES = ["captured", "refunded", "failed", "unknown", "pending"];

export default async function ThanksPage({ searchParams }: Pick<Props, "searchParams">) {
  const { intent } = await searchParams;
  const t = await getTranslations("Thanks");
  const db = publicDb();
  // shortcut: donation_status says "pending" for any well-formed id, so only a missing or malformed one shows "unknown"; check the intent exists if that matters.
  let status = intent && UUID.test(intent) ? "pending" : "unknown";
  if (db && status === "pending") {
    const { data } = await db.rpc("donation_status", { p_intent: intent });
    if (typeof data === "string" && STATUSES.includes(data)) status = data;
  }
  return (
    <div className="pagehead">
      <div className="wrap">
        <div className="crumb">
          <Link href="/">{t("home")}</Link> / <Link href="/give">{t("give")}</Link> / {t("crumb")}
        </div>
        <h1 className="h-xl" style={{ maxWidth: "20ch" }}>
          {t(`${status}.title`)}
        </h1>
        <p className="lede" style={{ marginTop: "16px", maxWidth: "54ch" }}>
          {t(`${status}.body`)}
        </p>
      </div>
    </div>
  );
}
