import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/** Ask page example chips: each opens the search results for its question. */
export function AskJumpChips() {
  const t = useTranslations("AskPage");
  const examples: Array<{ label: string; q: string; lang?: string }> = [
    { label: t("example.businessShort"), q: t("example.businessQuery") },
    { label: t("example.trainingShort"), q: t("example.training") },
    { label: "सिलाई का काम", q: "मुझे सिलाई का काम शुरू करना है", lang: "hi" },
    { label: t("example.health"), q: t("example.healthQuery") },
  ];
  return (
    <div className="askrow">
      {examples.map((ex) => (
        <Link key={ex.q} className="chip" lang={ex.lang} href={{ pathname: "/search", query: { q: ex.q } }}>
          {ex.label}
        </Link>
      ))}
    </div>
  );
}
