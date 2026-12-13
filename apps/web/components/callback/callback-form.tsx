"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { submitCallback } from "@/app/[locale]/(public)/callback/actions";
import { Button } from "@/components/ui/primitives";
import type { CallbackState } from "@/lib/forms/callback";
import { CALLBACK_TIMES, HONEYPOT_FIELD } from "@/lib/forms/client";
import { ENQUIRY_TYPES } from "@/lib/forms/enquiry";

/* The callback form. Same behaviour as the Contact form: works without JavaScript, and a failed send keeps what was typed. */
export function CallbackForm() {
  const locale = useLocale();
  const t = useTranslations("Callback");
  const notice = useTranslations("Contact")("notice");
  const [state, action, pending] = useActionState<CallbackState, FormData>(submitCallback, { status: "idle" });
  // Set once on first render; the server rejects forms sent faster than a person types.
  const [startedAt] = useState(() => Date.now());
  const ref = useRef<HTMLDivElement>(null);

  // After an answer, focus the first field to fix, or the thank-you that replaced the form.
  useEffect(() => {
    if (state.status === "invalid") ref.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
    if (state.status === "sent") ref.current?.focus();
  }, [state]);

  // Sent without React's automatic form reset, which would empty a form that failed.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  if (state.status === "sent") {
    return (
      <div ref={ref} role="status" tabIndex={-1}>
        <h2 className="h-sm">{t("sentTitle")}</h2>
        <p className="small" style={{ marginTop: "10px" }}>{t("sentBody")}</p>
      </div>
    );
  }

  const values = state.status === "idle" ? {} : (state.values ?? {});
  const problem = (field: "name" | "phone") =>
    state.status === "invalid" && state.fields.includes(field) ? { "aria-invalid": true, "aria-describedby": `cb-${field}-error` } : {};
  const errorText = (field: "name" | "phone") =>
    state.status === "invalid" && state.fields.includes(field) && (
      <p className="small" id={`cb-${field}-error`} style={{ marginTop: "6px", color: "var(--coral-ink)" }}>{t(`invalid.${field}`)}</p>
    );

  return (
    <div ref={ref}>
      <form action={action} onSubmit={send} noValidate>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="started_at" value={startedAt} />
        <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
        <div className="field">
          <label htmlFor="cb-name">{t("name")}</label>
          <input id="cb-name" name="name" defaultValue={values.name} autoComplete="name" required maxLength={200} {...problem("name")} />
          {errorText("name")}
        </div>
        <div className="field">
          <label htmlFor="cb-phone">{t("phone")}</label>
          <input id="cb-phone" name="phone" defaultValue={values.phone} type="tel" autoComplete="tel" required maxLength={40} {...problem("phone")} />
          {errorText("phone")}
        </div>
        <div className="field">
          <label htmlFor="cb-time">{t("time")}</label>
          <select id="cb-time" name="callback_time" defaultValue={values.callback_time}>
            {CALLBACK_TIMES.map((value) => (
              <option key={value} value={value}>{t(`times.${value}`)}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="cb-topic">{t("topic")}</label>
          <select id="cb-topic" name="enquiry_type" defaultValue={values.enquiry_type ?? "scheme_help"}>
            {ENQUIRY_TYPES.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <p className="small" style={{ marginBottom: "16px" }}>{notice}</p>
        {(state.status === "error" || state.status === "limited") && (
          <p className="small" role="alert" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>{t(state.status)}</p>
        )}
        <Button type="submit" disabled={pending}>{t("send")}</Button>
      </form>
    </div>
  );
}
