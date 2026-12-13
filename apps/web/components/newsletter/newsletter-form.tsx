"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { subscribeNewsletter } from "@/app/[locale]/(public)/newsletter/actions";
import { SegmentSelect } from "@/components/newsletter/segment-select";
import { Button } from "@/components/ui/primitives";
import { HONEYPOT_FIELD } from "@/lib/forms/client";
import type { NewsletterState } from "@/lib/forms/newsletter";

/** Newsletter sign-up. Works without JavaScript: the form posts to the action and the values handed back refill it. */
export function NewsletterForm() {
  const locale = useLocale();
  const t = useTranslations("Newsletter");
  const [state, action, pending] = useActionState<NewsletterState, FormData>(subscribeNewsletter, { status: "idle" });
  // Set once on first render; the server rejects forms sent faster than a person types.
  const [startedAt] = useState(() => Date.now());

  // Send without React's automatic form reset, so a failed send keeps what was typed.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  if (state.status === "sent") {
    return (
      <div role="status">
        <h2 className="h-sm">{t("sentTitle")}</h2>
        <p className="small" style={{ marginTop: "10px" }}>{t("sentBody")}</p>
      </div>
    );
  }

  const values = "values" in state ? state.values : undefined;
  const invalid = state.status === "invalid";
  return (
    <form action={action} onSubmit={send} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="started_at" value={startedAt} />
      <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      <div className="field">
        <label htmlFor="nl-email">{t("email")}</label>
        <input id="nl-email" name="email" type="email" autoComplete="email" required defaultValue={values?.email} aria-invalid={invalid || undefined} aria-describedby={invalid ? "nl-error" : undefined} />
      </div>
      <SegmentSelect id="nl-segment" label={t("segment")} value={values?.segment} />
      {/* content-gap: newsletter consent wording, for the Foundation to approve (messages Newsletter.notice). */}
      <p className="small" style={{ marginBottom: "16px" }}>{t("notice")}</p>
      {state.status !== "idle" && (
        <p className="small" role="alert" id="nl-error" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>{t(state.status)}</p>
      )}
      <Button type="submit" disabled={pending}>{t("submit")}</Button>
    </form>
  );
}
