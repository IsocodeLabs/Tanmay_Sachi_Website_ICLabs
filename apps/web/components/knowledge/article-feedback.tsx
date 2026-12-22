"use client";

import { useActionState, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { submitArticleFeedback } from "@/app/[locale]/(public)/knowledge/[slug]/actions";
import type { FeedbackState } from "@/lib/forms/feedback";
import { FEEDBACK_ANSWERS, HONEYPOT_FIELD } from "@/lib/forms/client";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";
import { WaitedField } from "@/components/ui/waited-field";

/*
 * "Was this useful?" under an article, markup unchanged from the Approved
 * Design: each chip is a submit button carrying its answer. Works without
 * JavaScript; nothing typed is lost because nothing is typed.
 */
export function ArticleFeedback({ slug, lang }: { slug: string; lang?: string }) {
  const locale = useLocale();
  const t = useTranslations("Feedback");
  const [state, action, pending] = useActionState<FeedbackState, FormData>(submitArticleFeedback, { status: "idle" });
  const pressed = useRef<HTMLInputElement>(null);
  const ref = useAnswerFocus(state);

  return (
    <form
      ref={state.status === "sent" ? undefined : ref}
      aria-labelledby="feedback-question"
      action={action}
      lang={lang}
      style={{ marginTop: "34px", padding: "20px 22px", background: "var(--paper-alt)", display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="slug" value={slug} />
      <WaitedField />
      <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      <strong id="feedback-question" style={{ fontSize: "15.5px" }}>
        {t("question")}
      </strong>
      {state.status === "sent" ? (
        <span ref={ref} tabIndex={-1} className="small" role="status">
          {t("sent")}
        </span>
      ) : (
        <>
          {" "}
          {FEEDBACK_ANSWERS.map(([value]) => (
            <button key={value} type="submit" name="answer" value={value} className="chip" disabled={pending} onClick={() => { pressed.current!.value = value; }}>
              {t(`answers.${value}`)}
            </button>
          ))}
          {/* React does not learn which button was pressed before iOS 15.4 / Chrome 81. After the buttons: the first answer counts. */}
          <input type="hidden" name="answer" ref={pressed} />
          {" "}
          <span className="small" role={state.status === "idle" ? undefined : "alert"}>
            {state.status === "idle" ? t("note") : t(state.status)}
          </span>
        </>
      )}
    </form>
  );
}
