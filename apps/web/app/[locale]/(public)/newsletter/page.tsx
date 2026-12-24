import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { NewsletterForm } from "@/components/newsletter/newsletter-form";
import { staticMetadata } from "@/lib/page-metadata";

export const generateMetadata = staticMetadata("/newsletter", "Newsletter");

export default async function NewsletterPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale as Locale);
  const t = await getTranslations("Newsletter");
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">{t("home")}</Link> / {t("crumb")}
          </div>
          <h1 className="h-xl" style={{ maxWidth: "18ch" }}>{t("title")}</h1>
          <p className="lede" style={{ marginTop: "16px", maxWidth: "52ch" }}>{t("lede")}</p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <div style={{ maxWidth: "560px" }}>
            <NewsletterForm />
          </div>
        </div>
      </section>
    </>
  );
}
