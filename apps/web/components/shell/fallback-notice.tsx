"use client";

import { useTranslations } from "next-intl";
import { SamePageLink } from "./same-page-link";

// Shown at the top of a Hindi page whose content has not been published in
// Hindi yet (Agreement cl. 3.2: "fallback to English where a Hindi version is
// not yet published"). The notice itself is English until the Foundation
// supplies its Hindi wording (messages/hi.json, key Language.fallbackNotice).
export function FallbackNotice() {
  const t = useTranslations("Language");
  return (
    <div className="langnote" role="note">
      <div className="wrap">
        <span>{t("fallbackNotice")}</span>{" "}
        <SamePageLink className="tlink" locale="en" hrefLang="en">
          {t("fallbackLink")}
        </SamePageLink>
      </div>
    </div>
  );
}
