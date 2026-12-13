import { getTranslations } from "next-intl/server";
import { AlertForm } from "@/components/alerts/alert-form";
import { Led } from "@/components/ui/primitives";
import { getAlertCategories, type Locale } from "@/lib/content";
import { alertChannels } from "@/lib/forms/alerts";
import { publicDb } from "@/lib/supabase/public";

/** The scheme alerts section on /schemes and every scheme page. */
export async function AlertSignup({ locale }: { locale: Locale }) {
  const [t, channels, categories] = await Promise.all([getTranslations("Alerts"), alertChannels(publicDb(), locale), getAlertCategories()]);
  return (
    <section id="alerts" className="tight">
      <div className="wrap">
        <Led>{t("led")}</Led>
        <div className="two">
          <div>
            <h2 className="h-md">{t("title")}</h2>
            <p className="body" style={{ marginTop: "14px" }}>{t("body")}</p>
          </div>
          <AlertForm channels={channels} categories={categories} />
        </div>
      </div>
    </section>
  );
}
