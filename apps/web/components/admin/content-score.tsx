"use client";

import { useEffect, useRef, useState } from "react";
import { scoreContent } from "@/lib/admin/content-score";

/*
 * The content check under an article's or site page's form. Sits inside the
 * form and reads its fields as the person types; nothing is sent anywhere.
 */

type ByLocale<T> = { en: T; hi: T };

type Props = {
  /** The form's starting values. */
  initial: Record<string, string>;
  /** Alt text of the item's image, or null when it has none. */
  imageAlt?: ByLocale<string | null>;
  /** A site page's saved search descriptions; an article uses the Summary field instead. */
  descriptions?: ByLocale<string>;
};

export function ContentScore({ initial, imageAlt, descriptions }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [v, setV] = useState(initial);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => setV(Object.fromEntries([...new FormData(form).entries()].map(([k, x]) => [k, String(x)])));
    form.addEventListener("input", read);
    return () => form.removeEventListener("input", read);
  }, []);

  return (
    <section ref={ref} aria-labelledby="content-score" style={{ border: "1px solid var(--rule)", padding: "20px", margin: "24px 0" }}>
      <h2 id="content-score" className="h-sm">Content check</h2>
      <p className="small" style={{ margin: "6px 0 0" }}>
        Updates as you type. A guide for writing, not a rule: you can publish with any score.
        {descriptions && " The description is the page's saved search description (SEO fields), not a field in this form."}
      </p>
      {(["en", "hi"] as const).map((locale) => {
        const get = (name: string) => v[`${locale}_${name}`] ?? "";
        if (locale === "hi" && !get("title")) return null;
        const result = scoreContent({
          keyword: get("target_keyword"),
          title: get("title"),
          description: descriptions ? descriptions[locale] : get("summary"),
          body: get("body"),
          imageAlt: imageAlt?.[locale] ?? null,
        });
        return (
          <div key={locale} style={{ marginTop: "16px" }}>
            <h3 style={{ fontSize: "15px", fontWeight: 600 }}>{locale === "en" ? "English" : "Hindi"}</h3>
            <p className="small" role="status">{result ? `Score: ${result.score} out of 100` : "Fill in the target keyword to see a score."}</p>
            {result && (
              <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
                {result.checks.map((c) => (
                  <li key={c.label} className="small" style={{ padding: "4px 0" }}>
                    <strong style={c.ok ? undefined : { color: "var(--coral-ink)" }}>{c.ok ? "Done" : "To fix"}</strong> · {c.label}
                    {!c.ok && `. ${c.fix}`}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
