"use client";

import { startTransition, useActionState, useId, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/primitives";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";

/*
 * One form for every bilingual content type (articles, site pages, projects).
 * Plain fields first, then an English and an optional Hindi fieldset with the
 * same translated fields. A refused save keeps what was typed.
 */

/** `field` names the one field to correct, when the answer is about one. */
export type FormState = { status: "idle" } | { status: "error"; message: string; field?: string; values: Record<string, string> };

export type Field = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "select" | "checkbox" | "file";
  accept?: string;
  options?: ReadonlyArray<readonly [string, string]>;
  hint?: string;
  rows?: number;
  required?: boolean;
  inputMode?: "numeric" | "decimal";
};

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  initial: Record<string, string>;
  fields: Field[];
  translated: Field[];
  submitLabel?: string;
  /** Shown inside the form, above the save button. */
  children?: ReactNode;
};

export function ContentForm({ action, initial, fields, translated, submitLabel = "Save", children }: Props) {
  const [state, run, pending] = useActionState(action, { status: "idle" });
  const ref = useAnswerFocus(state);
  const v = state.status === "error" ? state.values : initial;
  // Not a fixed id: a page can hold two of these forms.
  const errorId = useId();
  const errorOf = (name: string) => (state.status === "error" && state.field === name ? errorId : undefined);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => run(data));
  }

  return (
    <form ref={ref} action={run} onSubmit={submit} noValidate className="adm-form">
      <div className="adm-grid">
        {fields.map((f) => (
          <Input key={f.name} field={f} value={v[f.name]} errorId={errorOf(f.name)} />
        ))}
      </div>
      {translated.length > 0 && (["en", "hi"] as const).map((locale) => (
        <fieldset key={locale} style={{ border: "1px solid var(--rule)", padding: "20px", margin: "24px 0" }}>
          <legend className="h-sm" style={{ padding: "0 8px" }}>
            {locale === "en" ? "English" : "Hindi (optional)"}
          </legend>
          <div className="adm-grid">
          {translated.map((f) => (
            <Input
              key={f.name}
              field={{ ...f, name: `${locale}_${f.name}`, required: locale === "en" && f.required }}
              value={v[`${locale}_${f.name}`]}
              errorId={errorOf(`${locale}_${f.name}`)}
              lang={locale}
            />
          ))}
          </div>
        </fieldset>
      ))}
      {children}
      {state.status === "error" && (
        <p className="small" role="alert" id={errorId} style={{ marginBottom: "16px", color: "var(--coral-ink)", whiteSpace: "pre-line" }}>
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}

/** `lang` is the language of what is typed; the labels are English. `errorId` is the message about this field. */
function Input({ field: f, value, lang, errorId }: { field: Field; value?: string; lang?: "en" | "hi"; errorId?: string }) {
  const hintId = f.hint ? `${f.name}-hint` : undefined;
  const hint = f.hint && (
    <div className="hint" id={hintId}>
      {f.hint}
    </div>
  );
  const aria = { "aria-invalid": errorId ? true : undefined, "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined };
  const common = { id: f.name, name: f.name, lang, defaultValue: value, required: f.required, ...aria };
  if (f.type === "checkbox") {
    return (
      <div className="field wide">
        <label style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <input type="checkbox" name={f.name} defaultChecked={value === "on"} {...aria} style={{ width: "auto" }} />
          {f.label}
        </label>
        {hint}
      </div>
    );
  }
  return (
    <div className={f.type === "textarea" || f.type === "file" ? "field wide" : "field"}>
      <label htmlFor={f.name}>{f.label}{f.required && " (required)"}</label>
      {f.type === "file" ? (
        // A browser never re-fills a file input, so it takes no value.
        <input type="file" id={f.name} name={f.name} accept={f.accept} required={f.required} {...aria} />
      ) : f.type === "textarea" ? (
        <textarea {...common} rows={f.rows ?? 4} />
      ) : f.type === "select" ? (
        <select {...common}>
          {f.options?.map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>
      ) : (
        <input {...common} inputMode={f.inputMode} />
      )}
      {hint}
    </div>
  );
}
