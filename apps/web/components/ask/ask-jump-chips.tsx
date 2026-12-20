"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";

// Ask page example chips: as in the mockup (runAsk(q, 1)), they go to the
// home page Ask box and show the illustrative answer for that question.
export function AskJumpChips() {
  const t = useTranslations("AskPage");
  const examples: Array<{ label: string; q: string; lang?: string }> = [
    { label: t("example.businessShort"), q: t("example.businessQuery") },
    { label: t("example.trainingShort"), q: t("example.training") },
    { label: "सिलाई का काम", q: "मुझे सिलाई का काम शुरू करना है", lang: "hi" },
    { label: t("example.health"), q: t("example.healthQuery") },
  ];
  const router = useRouter();
  return (
    <div className="askrow">
      {examples.map((ex) => (
        <button
          key={ex.q}
          type="button"
          className="chip"
          lang={ex.lang}
          onClick={() => router.push({ pathname: "/", query: { ask: ex.q } })}
        >
          {ex.label}
        </button>
      ))}
    </div>
  );
}
