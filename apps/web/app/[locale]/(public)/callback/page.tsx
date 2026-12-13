import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CallbackForm } from "@/components/callback/callback-form";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

// "Request a callback" (WP23), linked from the footer and the Ask page.
// Design approval pending: house classes only, laid out like Contact.

export const metadata: Metadata = { title: "Request a callback" };

export default async function CallbackPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale as Locale);
  const t = await getTranslations("Callback");
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">{t("home")}</Link> / {t("title")}
          </div>
          <h1 className="h-xl">{t("title")}</h1>
          <p className="lede" style={{ marginTop: "16px", maxWidth: "52ch" }}>
            {/* content-gap: the Foundation's calling hours and how soon it calls back */}
            {t("lede")}
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <div style={{ maxWidth: "560px" }}>
            <CallbackForm />
          </div>
        </div>
      </section>
    </>
  );
}
