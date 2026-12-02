"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { ArticleFormState } from "@/app/admin/(app)/articles/actions";
import { Button } from "@/components/ui/primitives";

export type ArticleValues = Record<string, string>;

type Props = {
  action: (prev: ArticleFormState, form: FormData) => Promise<ArticleFormState>;
  initial: ArticleValues;
};

const KINDS = [
  ["guide", "Guide"],
  ["research", "Research"],
  ["field_note", "Field note"],
] as const;

/** Create or edit an article in English and Hindi. Hindi may stay empty; the site then shows English with a notice. */
export function ArticleForm({ action, initial }: Props) {
  const [state, run, pending] = useActionState(action, { status: "idle" });
  const [values] = useState(initial);
  const v = state.status === "error" ? state.values : values;

  // Send without React's automatic form reset so a refused save keeps what was typed.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => run(data));
  }

  return (
    <form action={run} onSubmit={submit} noValidate style={{ maxWidth: "760px" }}>
      <div className="field">
        <label htmlFor="slug">Web address</label>
        <input id="slug" name="slug" defaultValue={v.slug} required aria-describedby="slug-hint" />
        <div className="hint" id="slug-hint">
          Appears as /knowledge/<em>web-address</em>. Lower-case letters, numbers and hyphens.
        </div>
      </div>
      <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
        <div className="field" style={{ flex: "1 1 200px" }}>
          <label htmlFor="kind">Kind</label>
          <select id="kind" name="kind" defaultValue={v.kind || "guide"}>
            {KINDS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ flex: "1 1 200px" }}>
          <label htmlFor="read_minutes">Reading time (minutes)</label>
          <input id="read_minutes" name="read_minutes" inputMode="numeric" defaultValue={v.read_minutes} />
        </div>
      </div>

      {(["en", "hi"] as const).map((locale) => (
        <fieldset key={locale} lang={locale} style={{ border: "1px solid var(--rule)", padding: "20px", margin: "24px 0" }}>
          <legend className="h-sm" style={{ padding: "0 8px" }}>
            {locale === "en" ? "English" : "Hindi (optional)"}
          </legend>
          <div className="field">
            <label htmlFor={`${locale}_title`}>Title</label>
            <input id={`${locale}_title`} name={`${locale}_title`} defaultValue={v[`${locale}_title`]} required={locale === "en"} />
          </div>
          <div className="field">
            <label htmlFor={`${locale}_summary`}>Summary</label>
            <textarea id={`${locale}_summary`} name={`${locale}_summary`} rows={3} defaultValue={v[`${locale}_summary`]} />
          </div>
          <div className="field">
            <label htmlFor={`${locale}_body`}>Body</label>
            <textarea id={`${locale}_body`} name={`${locale}_body`} rows={12} defaultValue={v[`${locale}_body`]} />
            <div className="hint">Plain text. Leave a blank line between paragraphs.</div>
          </div>
        </fieldset>
      ))}

      {state.status === "error" && (
        <p className="small" role="alert" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        Save draft
      </Button>
    </form>
  );
}
