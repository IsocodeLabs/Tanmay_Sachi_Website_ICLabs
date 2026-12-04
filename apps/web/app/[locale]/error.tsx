"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/primitives";

// 500. Not in the Approved Design (TDD Appendix A: "to be designed and
// approved"); same page-head pattern as the 404 so both can be approved together.
// Error details are never shown to visitors; Next.js logs them on the server.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("ServerError");
  return (
    <main id="main">
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">{t("home")}</Link> / {t("crumb")}
          </div>
          <h1 className="h-xl" style={{ maxWidth: "16ch" }}>
            {t("title")}
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "56ch" }}>
            {t("lede")}
          </p>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          <div className="cta" style={{ marginTop: 0 }}>
            <Button onClick={reset}>{t("retry")}</Button>
            <Button ghost href="/">
              {t("homeLink")}
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
