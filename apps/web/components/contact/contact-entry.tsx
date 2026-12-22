import { useLocale } from "next-intl";
import type { getOrganisation } from "@/lib/content";
import { textLang } from "@/lib/i18n/content";

type Contact = NonNullable<Awaited<ReturnType<typeof getOrganisation>>>["contacts"][number];

/** One recorded contact of the organisation, inside a <dl>. */
export function ContactEntry({ contact: c }: { contact: Contact }) {
  const locale = useLocale();
  return (
    <div style={{ marginBottom: "12px" }}>
      <dt style={{ color: "var(--ink50)" }} lang={textLang(locale, c.role)}>{c.role}</dt>
      {(c.name || c.designation) && <dd lang={textLang(locale, c.name + c.designation)}>{[c.name, c.designation].filter(Boolean).join(" · ")}</dd>}
      {c.email && <dd><a href={`mailto:${c.email}`}>{c.email}</a></dd>}
      {c.phone && <dd><a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}>{c.phone}</a></dd>}
    </div>
  );
}
