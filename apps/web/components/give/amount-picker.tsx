"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { rupeesToPaise } from "@/lib/format/money";
import { textLang } from "@/lib/i18n/content";

/*
 * Give page amount tiers (`.amounts`) and the "Funds …" line (#what2).
 * Selecting an amount updates the line, as in the mockup. The tier copy is the
 * mockup's illustrative text; in pass 2 each tier derives from a project cost
 * line (`giving_tiers ← cost_breakdown`, commitment 3) and is never typed here.
 * In the Give form the chosen tier's label ("₹2,500") is sent as `name`; "Other"
 * shows a field for the amount instead.
 */
export type GivingTier = { label: string; funds: string };

const MOCKUP_TIERS: GivingTier[] = [
  { label: "₹500", funds: "training materials for one participant" },
  { label: "₹1,000", funds: "a month of connectivity for a learning centre" },
  { label: "₹2,500", funds: "digital skills training support for one woman" },
  { label: "₹5,000", funds: "a week of trainer time" },
  { label: "₹10,000", funds: "a full training batch of twelve" },
];

export function AmountPicker({
  tiers: published,
  defaultIndex = 2,
  name = "amount",
  defaultAmount,
  invalid,
  onAmount,
}: {
  /** The published tiers; the mockup ones show without them. "Other" is always added last. */
  tiers?: GivingTier[];
  defaultIndex?: number;
  name?: string;
  /** The amount sent last time, when a failed send hands it back. */
  defaultAmount?: string;
  invalid?: boolean;
  /** Called with the chosen amount as typed or labelled ("₹2,500", "1200"). */
  onAmount?: (amount: string) => void;
}) {
  const locale = useLocale();
  const t = useTranslations("Give");
  const tiers = [...(published ?? MOCKUP_TIERS), { label: t("other"), funds: t("otherFunds") }];
  const otherIndex = tiers.findIndex((tier) => rupeesToPaise(tier.label) === null);
  const returned = defaultAmount ? tiers.findIndex((tier) => tier.label === defaultAmount) : -1;
  const [selected, setSelected] = useState(
    returned >= 0 ? returned : defaultAmount && otherIndex >= 0 ? otherIndex : defaultIndex,
  );
  const [other, setOther] = useState(returned < 0 ? (defaultAmount ?? "") : "");
  const current = tiers[selected];
  const isOther = selected === otherIndex;
  const amount = isOther ? other : (current?.label ?? "");
  useEffect(() => onAmount?.(amount), [onAmount, amount]);
  return (
    <>
      <div className="amounts" role="group" aria-label={t("howMuch")}>
        {tiers.map((tier, i) => (
          <button key={tier.label} type="button" className="amt" aria-pressed={selected === i} onClick={() => setSelected(i)}>
            {tier.label}
          </button>
        ))}
      </div>
      {isOther ? (
        <div className="field" style={{ marginTop: "12px", maxWidth: "240px" }}>
          <label htmlFor="damt">{t("otherAmount")}</label>
          <input
            id="damt"
            name={name}
            inputMode="decimal"
            value={other}
            onChange={(e) => setOther(e.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "give-amount-error" : undefined}
          />
        </div>
      ) : (
        <input type="hidden" name={name} value={current?.label ?? ""} />
      )}
      <p className="small" id="what2" style={{ marginTop: "12px" }} aria-live="polite">
        {t.rich("funds", {
          what: current?.funds ?? "",
          b: (c) => <b className={published ? undefined : "ph"} lang={textLang(locale, current?.funds)}>{c}</b>,
        })}
        {/* cms: from project.giving_tiers */}
      </p>
    </>
  );
}
