"use client";

import { useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { submitArticleFeedback } from "@/app/[locale]/(public)/knowledge/[slug]/actions";
import type { FeedbackState } from "@/lib/forms/feedback";
import { FEEDBACK_ANSWERS, HONEYPOT_FIELD } from "@/lib/forms/client";

/*
 * "Was this useful?" under an article, markup unchanged from the Approved
 * Design: each chip is a submit button carrying its answer. Works without
 * JavaScript; nothing typed is lost because nothing is typed.
 */
export function ArticleFeedback({ slug }: { slug: string }) {
  const locale = useLocale();
  const t = useTranslations("Feedback");
  const [state, action, pending] = useActionState<FeedbackState, FormData>(submitArticleFeedback, { status: "idle" });
  // Set once on first render; the server ignores answers sent faster than a person reads.
  const [startedAt] = useState(() => Date.now());

  return (
    <form
      action={action}
      style={{ marginTop: "34px", padding: "20px 22px", background: "var(--paper-alt)", display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="started_at" value={startedAt} />
      <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      <strong style={{ fontSize: "15.5px" }}>
        Was this useful?
      </strong>
      {state.status === "sent" ? (
        <span className="small" role="status">
          {t("sent")}
        </span>
      ) : (
        <>
          {" "}
          {FEEDBACK_ANSWERS.map(([value, label]) => (
            <button key={value} type="submit" name="answer" value={value} className="chip" disabled={pending}>
              {label}
            </button>
          ))}
          {" "}
          <span className="small" role={state.status === "idle" ? undefined : "alert"}>
            {state.status === "idle" ? "Feedback decides what we write next." : t(state.status)}
          </span>
        </>
      )}
    </form>
  );
}
