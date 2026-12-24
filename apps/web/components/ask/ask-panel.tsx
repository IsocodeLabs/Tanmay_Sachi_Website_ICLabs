import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";

/*
 * Home page Ask box (`.ask`). It opens the search results: published schemes, articles and projects.
 * Written answers by AI are Phase 2 (Agreement cl. 4). Plain form and links, so it works without JavaScript.
 */
export function AskPanel({ locale }: { locale: string }) {
  const t = useTranslations("AskPage");
  return (
    <div className="ask">
      <div className="ask-top">
        <h2>{t("panelTitle")}</h2>
        <span className="small">{t("panelLanguages")}</span>
      </div>
      <form className="askbox" action={`/${locale}/search`} role="search">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5F656C" strokeWidth="1.7" strokeLinecap="round" style={{ flex: "none" }} aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.6-3.6" />
        </svg>{" "}
        <input id="askq" name="q" required aria-label={t("panelLabel")} placeholder={t("panelPlaceholder")} />{" "}
        <Button sm type="submit">
          {t("find")}
        </Button>
      </form>
      <div className="askrow">
        <Link className="chip" href={{ pathname: "/search", query: { q: t("example.businessQuery") } }}>{t("example.business")}</Link>
        <Link className="chip" href={{ pathname: "/search", query: { q: "मुझे सिलाई का काम शुरू करना है" } }} lang="hi">मुझे सिलाई का काम शुरू करना है</Link>
        <Link className="chip" href={{ pathname: "/search", query: { q: t("example.training") } }}>{t("example.training")}</Link>
        <Link className="chip" href="/partner">{t("example.csr")}</Link>
      </div>
    </div>
  );
}
