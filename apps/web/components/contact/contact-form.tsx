"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { submitEnquiry } from "@/app/[locale]/(public)/contact/actions";
import { Button } from "@/components/ui/primitives";
import type { EnquiryState } from "@/lib/forms/enquiry";
import { ENQUIRY_TYPES, HONEYPOT_FIELD } from "@/lib/forms/client";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";
import { WaitedField } from "@/components/ui/waited-field";

/*
 * The Contact form (`#p-contact`), markup unchanged from the Approved Design,
 * now sent to the leads table through a server action. Works without
 * JavaScript too: the form posts to the action directly.
 */
export function ContactForm() {
  const locale = useLocale();
  const t = useTranslations("Contact");
  const types = useTranslations("EnquiryTypes");
  const [state, action, pending] = useActionState<EnquiryState, FormData>(submitEnquiry, { status: "idle" });
  const answer = useAnswerFocus(state);

  // With JavaScript, send without React's automatic form reset, so a failed send
  // keeps what was typed (the reset would also put the select back to its first
  // choice). Without JavaScript the form posts to the same action, and the
  // values handed back refill it.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  const invalid = state.status === "invalid" ? state.fields : [];
  const problem = (fields: typeof invalid) => fields.find((f) => invalid.includes(f));
  const bad = (...fields: typeof invalid) => (problem(fields) ? { "aria-invalid": true, "aria-describedby": `contact-${problem(fields)}-error` } : {});
  const errorText = (...fields: typeof invalid) => {
    const p = problem(fields);
    return p && <p className="small" id={`contact-${p}-error`} style={{ marginTop: "6px", color: "var(--coral-ink)" }}>{t(`invalid.${p}`)}</p>;
  };
  const values = state.status === "invalid" || state.status === "error" || state.status === "limited" ? (state.values ?? {}) : {};

  if (state.status === "sent") {
    return (
      <div ref={answer} role="status" tabIndex={-1}>
        <h2 className="h-sm">{t("sentTitle")}</h2>
        <p className="small" style={{ marginTop: "10px" }}>
          {t("sentBody")}
        </p>
      </div>
    );
  }

  return (
    <form ref={answer} action={action} onSubmit={send} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <WaitedField />
      <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      <div className="field">
        <label htmlFor="ct">
          {t("about")}
        </label>
        {" "}
        <select id="ct" name="enquiry_type" defaultValue={values.enquiry_type}>
          {ENQUIRY_TYPES.map(([value]) => (
            <option key={value} value={value}>
              {types(value)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="cn">
          {t("name")}
        </label>
        <input id="cn" name="name" maxLength={200} defaultValue={values.name} autoComplete="name" required {...bad("name")} />
        {errorText("name")}
      </div>
      <div className="field">
        <label htmlFor="co">
          {t("organisation")}
        </label>
        <input id="co" name="organisation" maxLength={200} defaultValue={values.organisation} autoComplete="organization" placeholder={t("organisationHint")} />
      </div>
      <div className="field">
        <label htmlFor="ce">
          {t("email")}
        </label>
        <input
          id="ce"
          name="email"
          defaultValue={values.email}
          type="email"
          autoComplete="email"
          {...bad("email", "contact")}
        />
        {errorText("email", "contact")}
      </div>
      <div className="field">
        <label htmlFor="cp">
          {t("phone")}
        </label>
        <input id="cp" name="phone" maxLength={40} defaultValue={values.phone} type="tel" autoComplete="tel" {...bad("contact")} />
      </div>
      <div className="field">
        <label htmlFor="cm">
          {t("message")}
        </label>
        <textarea id="cm" name="message" maxLength={5000} defaultValue={values.message} rows={5} required {...bad("message")} />
        {errorText("message")}
      </div>
      <p className="small" style={{ marginBottom: "16px" }}>
        {t("notice")}
      </p>
      {(state.status === "error" || state.status === "limited") && (
        <p className="small" role="alert" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {t(state.status)}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {t("send")}
      </Button>
    </form>
  );
}
