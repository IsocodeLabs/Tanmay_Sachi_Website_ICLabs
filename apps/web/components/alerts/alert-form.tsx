"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { signUpForAlerts } from "@/app/[locale]/(public)/schemes/actions";
import { AlertChoices } from "@/components/alerts/alert-choices";
import { Button } from "@/components/ui/primitives";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";
import { WaitedField } from "@/components/ui/waited-field";
import type { AlertChannel, AlertState } from "@/lib/forms/alerts";
import { HONEYPOT_FIELD } from "@/lib/forms/client";

/** Scheme alert sign-up. Works without JavaScript: the form posts to the action and the values handed back refill it. */
export function AlertForm({ channels, categories }: { channels: AlertChannel[]; categories: string[] }) {
  const locale = useLocale();
  const t = useTranslations("Alerts");
  const [state, action, pending] = useActionState<AlertState, FormData>(signUpForAlerts, { status: "idle" });
  const answer = useAnswerFocus(state);

  // Send without React's automatic form reset, so a failed send keeps what was typed.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  if (state.status === "sent") {
    return (
      <div ref={answer} role="status" tabIndex={-1}>
        <h3 className="h-sm">{t(`sentTitle.${state.channel}`)}</h3>
        <p className="small" style={{ marginTop: "10px" }}>{t("sentBody")}</p>
      </div>
    );
  }

  const values = "values" in state ? state.values : undefined;
  const badAddress = state.status === "invalid" && state.field !== "choices";
  const emailOnly = channels.length === 1;
  return (
    <form ref={answer} action={action} onSubmit={send} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <WaitedField />
      <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      {!emailOnly && (
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
          <legend style={{ padding: 0 }}>{t("channel")}</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 20px" }}>
            {channels.map((c) => (
              <label key={c} style={{ display: "flex", gap: "8px", alignItems: "center", padding: "6px 0" }}>
                <input type="radio" name="channel" value={c} defaultChecked={c === (values?.channel ?? "email")} style={{ width: "auto" }} />
                {t(`channels.${c}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="field">
        <label htmlFor="al-address">{t(emailOnly ? "address.email" : "address.any")}</label>
        <input
          id="al-address"
          name="address"
          type={emailOnly ? "email" : "text"}
          autoComplete={emailOnly ? "email" : undefined}
          required
          defaultValue={values?.address}
          aria-invalid={badAddress || undefined}
          aria-describedby={[!emailOnly && "al-hint", badAddress && "al-error"].filter(Boolean).join(" ") || undefined}
        />
        {!emailOnly && <div className="hint" id="al-hint">{t("phoneHint")}</div>}
      </div>
      <AlertChoices categories={categories} chosen={values ?? { states: [], categories: [] }} />
      {/* content-gap: consent wording for scheme alerts, for the Foundation to approve (messages Alerts.notice). */}
      <p className="small" style={{ marginBottom: "16px" }}>{t("notice")}</p>
      {state.status !== "idle" && (
        <p className="small" role="alert" id="al-error" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {state.status === "invalid" ? t(`invalid.${state.field}`) : t(state.status)}
        </p>
      )}
      <Button type="submit" disabled={pending}>{t("submit")}</Button>
    </form>
  );
}
