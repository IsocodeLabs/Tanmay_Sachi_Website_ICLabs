import { getTranslations, setRequestLocale } from "next-intl/server";
import { CallbackForm } from "@/components/callback/callback-form";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { staticMetadata } from "@/lib/page-metadata";

// "Request a callback" (WP23), linked from the footer and the Ask page.
// Design approval pending: house classes only, laid out like Contact.

export const generateMetadata = staticMetadata("/callback", "Callback");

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
