import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ContentForm } from "@/components/admin/content-form";
import { PublishControls } from "@/components/admin/publish-controls";
import { Badge, Button } from "@/components/ui/primitives";
import { formatPaise } from "@/lib/format/money";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { addTranche, deleteTranche, markVerified, saveScheme, setSchemePublished } from "../actions";
import { SCHEME_FIELDS, SCHEME_TRANSLATED, STATUS_BADGE, STATUS_LABEL } from "../fields";

export const metadata: Metadata = { title: "Edit scheme" };

type Bilingual = { en?: string; hi?: string } | null;

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "—");

export default async function EditSchemePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; verified?: string; error?: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const db = await adminDb();
  const [{ data: s }, { data: tranches }, { data: revisions }] = await Promise.all([
    db
      .from("schemes")
      .select("*, verifier:admin_users!verifying_editor(display_name), scheme_translations(locale, title, summary, status)")
      .eq("id", id)
      .maybeSingle(),
    db.from("scheme_tranches").select("id, position, label, min_paise, max_paise, raw_text").eq("scheme_id", id).order("position"),
    db
      .from("scheme_revisions")
      .select("id, changed_fields, source_of_change, decision, created_at, next, reviewer:admin_users!reviewer(display_name)")
      .eq("scheme_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (!s) notFound();

  const hi = (s.scheme_translations as { locale: string; title: string; summary: string | null; status: string }[]).find((t) => t.locale === "hi");
  const verifier = (s.verifier as { display_name: string } | null)?.display_name;
  const initial: Record<string, string> = {
    slug: s.slug,
    status: s.status,
    state: s.state,
    category: s.category ?? "",
    women_relevance: s.women_relevance ?? "",
    source_name: s.source_name ?? "",
    source_url: s.source_url ?? "",
    licence: s.licence ?? "",
    fetched_at: s.fetched_at ? String(s.fetched_at).slice(0, 10) : "",
    closes_on: s.closes_on ?? "",
    fields: JSON.stringify(s.fields ?? {}, null, 2),
    en_title: s.title,
    en_summary: s.summary ?? "",
    hi_title: hi?.title ?? "",
    hi_summary: hi?.summary ?? "",
  };
  const missing = [
    !s.source_name && "a source name",
    !s.source_url && "an official page link",
    !s.verified_at && "a verified date with a named verifier",
  ].filter(Boolean);

  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
        {s.title} <Badge variant={STATUS_BADGE[s.status as keyof typeof STATUS_LABEL]}>{STATUS_LABEL[s.status as keyof typeof STATUS_LABEL]}</Badge>
      </h1>
      {sp.saved && <p className="small" role="status">Saved.</p>}
      {sp.verified && <p className="small" role="status">Marked as verified today.</p>}
      {sp.error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{sp.error}</p>}

      <PublishControls
        items={[
          {
            locale: "en",
            label: "English",
            exists: true,
            published: s.is_published,
            blockedReason: missing.length ? `Publishing needs ${missing.join(", ")}.` : undefined,
          },
          { locale: "hi", label: "Hindi", exists: Boolean(hi), published: hi?.status === "published", blockedReason: !s.is_published ? "Publish English first." : undefined },
        ]}
        action={setSchemePublished.bind(null, s.id)}
      />

      <section aria-labelledby="provenance" style={{ border: "1px solid var(--rule)", padding: "20px", margin: "0 0 32px", maxWidth: "760px" }}>
        <h2 id="provenance" className="h-sm">Source and verification</h2>
        <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 16px", margin: "12px 0" }}>
          <dt className="small">Source</dt><dd>{s.source_name ?? "—"}</dd>
          <dt className="small">Official page</dt>
          <dd style={{ overflowWrap: "anywhere" }}>{s.source_url ? <a href={s.source_url} target="_blank" rel="noopener noreferrer">{s.source_url}</a> : "—"}</dd>
          <dt className="small">Licence</dt><dd>{s.licence ?? "—"}</dd>
          <dt className="small">Fetched</dt><dd>{date(s.fetched_at)}</dd>
          <dt className="small">Verified</dt><dd>{s.verified_at ? `${date(s.verified_at)} by ${verifier ?? "a former staff member"}` : "Not yet"}</dd>
        </dl>
        <form action={markVerified.bind(null, s.id)} style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <label style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <input type="checkbox" name="confirm" style={{ width: "auto" }} />
            I checked these details against the official page today
          </label>
          <Button type="submit" sm ghost>Mark verified</Button>
        </form>
      </section>

      <ContentForm action={saveScheme.bind(null, s.id)} initial={initial} fields={SCHEME_FIELDS} translated={SCHEME_TRANSLATED} submitLabel="Save" />

      <section id="tranches" aria-labelledby="tranches-h" style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" }}>
        <h2 id="tranches-h" className="h-sm">Amount bands</h2>
        {(tranches ?? []).length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>None.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, marginTop: "12px" }}>
            {(tranches ?? []).map((t) => {
              const label = t.label as Bilingual;
              const range = [t.min_paise, t.max_paise].some((x) => x !== null)
                ? `${t.min_paise !== null ? formatPaise(t.min_paise) : "up"} – ${t.max_paise !== null ? formatPaise(t.max_paise) : "no limit"}`
                : (t.raw_text as Bilingual)?.en;
              return (
                <li key={t.id} style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid var(--rule)" }}>
                  <span><strong>{label?.en}</strong>{label?.hi && <span lang="hi"> · {label.hi}</span>} · {range}</span>
                  <ConfirmDelete action={deleteTranche.bind(null, s.id, t.id)} item={label?.en ?? "band"} label="Remove" />
                </li>
              );
            })}
          </ul>
        )}
        <form action={addTranche.bind(null, s.id)} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", marginTop: "16px" }}>
          {[
            ["label_en", "Label (English)"],
            ["label_hi", "Label (Hindi, optional)"],
            ["min", "Minimum (₹)"],
            ["max", "Maximum (₹)"],
            ["raw_text", "Source wording if no figure"],
          ].map(([n, label]) => (
            <div key={n} className="field" style={{ flex: "1 1 150px", marginBottom: 0 }}>
              <label htmlFor={`t-${n}`}>{label}</label>
              <input id={`t-${n}`} name={n} lang={n === "label_hi" ? "hi" : undefined} inputMode={n === "min" || n === "max" ? "decimal" : undefined} required={n === "label_en"} />
            </div>
          ))}
          <Button type="submit" sm>Add band</Button>
        </form>
      </section>

      <section aria-labelledby="revisions" style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" }}>
        <h2 id="revisions" className="h-sm">Revisions</h2>
        <p className="small" style={{ margin: "4px 0 12px" }}>Every accepted or rejected change, kept permanently. Read-only.</p>
        {(revisions ?? []).length === 0 ? (
          <p className="small">None.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
                <th scope="col" style={{ padding: "6px 8px 6px 0" }}>When</th>
                <th scope="col" style={{ padding: "6px 8px" }}>Changed</th>
                <th scope="col" style={{ padding: "6px 8px" }}>From</th>
                <th scope="col" style={{ padding: "6px 8px" }}>Decision</th>
                <th scope="col" style={{ padding: "6px 8px" }}>By</th>
              </tr>
            </thead>
            <tbody>
              {(revisions ?? []).map((r) => (
                <tr key={r.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                  <td style={{ padding: "6px 8px 6px 0" }}>{new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                  <td style={{ padding: "6px 8px" }}>{(r.changed_fields as string[]).join(", ") || "—"}{r.decision === "rejected" && (r.next as { reason?: string })?.reason ? ` (reason: ${(r.next as { reason: string }).reason})` : ""}</td>
                  <td style={{ padding: "6px 8px" }}>{r.source_of_change === "editor" ? "Staff edit" : "Source change"}</td>
                  <td style={{ padding: "6px 8px" }}>{r.decision}</td>
                  <td style={{ padding: "6px 8px" }}>{(r.reviewer as unknown as { display_name: string } | null)?.display_name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
