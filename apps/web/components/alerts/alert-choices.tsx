import { useLocale, useTranslations } from "next-intl";
import { ALERT_STATES } from "@/lib/forms/client";
import { textLang } from "@/lib/i18n/content";

/*
 * Which schemes to hear about: states and categories as plain checkboxes, shared
 * by the sign-up form and the preferences page.
 */
export function AlertChoices({ categories, chosen }: { categories: string[]; chosen: { states: string[]; categories: string[] } }) {
  const locale = useLocale();
  const t = useTranslations("Alerts");
  const states = useTranslations("States");
  const boxes = (name: "states" | "categories", options: ReadonlyArray<readonly [string, string]>) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(220px, 100%), 1fr))", gap: "4px 16px" }}>
      {options.map(([value, label]) => (
        <label key={value} className="small" style={{ display: "flex", gap: "9px", alignItems: "flex-start", padding: "6px 0" }}>
          <input type="checkbox" name={name} value={value} defaultChecked={chosen[name].includes(value)} style={{ width: "auto", marginTop: "4px" }} />
          <span lang={textLang(locale, label)}>{label}</span>
        </label>
      ))}
    </div>
  );
  return (
    <>
      <details style={{ marginBottom: "16px" }} open={chosen.states.length > 0}>
        <summary style={{ cursor: "pointer", padding: "6px 0" }}>
          {t("states")} <span className="small">({t("statesAll")})</span>
        </summary>
        <fieldset style={{ border: 0, padding: 0, margin: "8px 0 0" }}>
          <legend className="sr-only">{t("states")}</legend>
          {boxes("states", ALERT_STATES.map(([code]) => [code, states(code)]))}
        </fieldset>
      </details>
      {categories.length > 0 && (
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
          <legend style={{ padding: 0 }}>{t("categories")}</legend>
          {boxes("categories", categories.map((c) => [c, c]))}
        </fieldset>
      )}
    </>
  );
}
