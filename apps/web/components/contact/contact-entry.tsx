import type { getOrganisation } from "@/lib/content";

type Contact = NonNullable<Awaited<ReturnType<typeof getOrganisation>>>["contacts"][number];

/** One recorded contact of the organisation, inside a <dl>. */
export function ContactEntry({ contact: c }: { contact: Contact }) {
  return (
    <div style={{ marginBottom: "12px" }}>
      <dt style={{ color: "var(--ink50)" }}>{c.role}</dt>
      {(c.name || c.designation) && <dd>{[c.name, c.designation].filter(Boolean).join(" · ")}</dd>}
      {c.email && <dd><a href={`mailto:${c.email}`}>{c.email}</a></dd>}
      {c.phone && <dd><a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}>{c.phone}</a></dd>}
    </div>
  );
}
