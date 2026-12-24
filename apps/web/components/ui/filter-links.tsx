import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { textLang } from "@/lib/i18n/content";

/** `.filters` chips as links (`?param=value`), so filtering works without JavaScript. */
export function FilterLinks({ label, path, param, options, active }: { label: string; path: string; param: string; options: ReadonlyArray<readonly [value: string, text: string]>; active?: string }) {
  const t = useTranslations("Filters");
  const locale = useLocale();
  return (
    <nav className="filters" aria-label={label}>
      <Link className="chip" href={path} scroll={false} aria-current={active ? undefined : "true"}>{t("all")}</Link>
      {options.map(([value, text]) => (
        <Link key={value} className="chip" href={`${path}?${new URLSearchParams({ [param]: value })}`} scroll={false} aria-current={active === value ? "true" : undefined} lang={textLang(locale, text)}>
          {text}
        </Link>
      ))}
    </nav>
  );
}
