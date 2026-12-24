import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm, type Field } from "@/components/admin/content-form";
import { SuggestAlt } from "@/components/admin/suggest-alt";
import { WithdrawConsent } from "@/components/admin/withdraw-consent";
import { Button } from "@/components/ui/primitives";
import { altTextConfigured } from "@/lib/admin/alt-text";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { addConsent, publishMedia, saveMedia, suggestAlt, unpublishMedia, withdrawConsent } from "../actions";
import { SLOTS } from "../slots";
import { usageText } from "../usage";

export const metadata: Metadata = { title: "Image" };

type Bilingual = { en?: string; hi?: string } | null;
type Consent = {
  id: string;
  who: string;
  how: string;
  consented_on: string;
  scope: string;
  reference: string;
  is_minor: boolean;
  guardian_name: string | null;
  withdrawn_at: string | null;
};

const FLASH: Record<string, string> = {
  uploaded: "Uploaded. Record a consent before publishing.",
  saved: "Saved.",
  consent: "Consent recorded.",
  published: "Published.",
  unpublished: "Unpublished; the public files are deleted.",
  unpublished_shared: "Unpublished. Another published picture uses the same files, so they stay public.",
};

export default async function MediaDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const db = await adminDb();
  const [{ data: m }, { data: consents }, { data: usages, error: usagesError }] = await Promise.all([
    db.from("media").select("*").eq("id", id).maybeSingle(),
    db.from("media_consents").select("*").eq("media_id", id).order("created_at", { ascending: false }).returns<Consent[]>(),
    db.from("media_usages").select("entity_type, entity_id, slot").eq("media_id", id),
  ]);
  if (!m) notFound();
  const { data: preview } = await db.storage.from("media-private").createSignedUrl(m.storage_path, 600);

  const alt = (m.alt_text as Bilingual) ?? {};
  const caption = (m.caption as Bilingual) ?? {};
  const art = (m.art_direction as Record<string, string> | null) ?? {};
  const flash = Object.keys(FLASH).find((k) => sp[k] && !(k === "published" && !m.is_published));
  const initial: Record<string, string> = {
    en_alt: alt.en ?? "",
    hi_alt: alt.hi ?? "",
    en_caption: caption.en ?? "",
    hi_caption: caption.hi ?? "",
    album: m.album ?? "",
    ...Object.fromEntries(SLOTS.map(([slot]) => [`art_${slot}`, art[slot] ?? ""])),
  };
  const fields: Field[] = [
    { name: "album", label: "Album" },
    ...SLOTS.map(([slot, label, brief]): Field => ({ name: `art_${slot}`, label: `Art direction: ${label}`, hint: `Design brief: ${brief} Note how this image meets it, or leave empty if it is not for this slot. Once published, the most recently published image with a note here fills the slot on the site.` })),
  ];
  const publishBlock =
    m.consent_status !== "held" ? "Publishing needs a named consent on file (commitment 7)." : undefined;

  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>{alt.en}</h1>
      {flash && <p className="small" role="status">{FLASH[flash]}</p>}
      {sp.error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{sp.error}</p>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "32px", margin: "16px 0 32px", alignItems: "start" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, short-lived */}
        <img src={preview?.signedUrl ?? ""} alt={alt.en ?? ""} style={{ width: "100%", height: "auto", background: "var(--rule)" }} />
        <div>
          <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 16px" }}>
            <dt className="small">Size</dt><dd>{m.width} × {m.height}</dd>
            <dt className="small">Consent</dt><dd>{m.consent_status === "held" ? `Held (ref. ${m.consent_reference})` : m.consent_status === "withdrawn" ? "Withdrawn" : "None on file"}</dd>
            <dt className="small">English</dt><dd>{m.is_published ? "Published" : "Not published"}</dd>
            <dt className="small">Hindi</dt>
            <dd>{(m.published_locales as string[]).includes("hi") ? "Published" : alt.hi ? (m.is_published ? "Not published (republish to include)" : "Ready with English") : "Needs Hindi alt text"}</dd>
          </dl>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "16px", alignItems: "center" }}>
            {m.is_published ? (
              <form action={unpublishMedia.bind(null, m.id)}><Button type="submit" ghost sm>Unpublish</Button></form>
            ) : (
              <form action={publishMedia.bind(null, m.id)}>
                <Button type="submit" sm disabled={Boolean(publishBlock)} aria-describedby={publishBlock ? "why-publish" : undefined}>Publish</Button>
              </form>
            )}
            {publishBlock && !m.is_published && <span id="why-publish" className="small">{publishBlock}</span>}
          </div>
          {!m.is_published && m.public_path && (
            <form action={unpublishMedia.bind(null, m.id)} style={{ marginTop: "16px" }}>
              <p className="small" style={{ marginBottom: "8px" }}>This picture is not on the site, but its public files were not deleted. Anyone with their address can still open them.</p>
              <Button type="submit" ghost sm>Delete public files</Button>
            </form>
          )}
          {altTextConfigured() &&
            (m.consent_status === "held" ? (
              <SuggestAlt action={suggestAlt.bind(null, m.id)} />
            ) : (
              <p className="small" style={{ marginTop: "16px" }}>Alt text suggestions need a consent on file, because the image is sent to Google.</p>
            ))}
        </div>
      </div>

      <ContentForm action={saveMedia.bind(null, m.id)} initial={initial} fields={fields} translated={[{ name: "alt", label: "Alt text", required: true }, { name: "caption", label: "Caption", type: "textarea", rows: 2 }]} submitLabel="Save" />

      <section aria-labelledby="consent" style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" }}>
        <h2 id="consent" className="h-sm">Consent register</h2>
        {(consents ?? []).length === 0 ? (
          <p className="small" style={{ margin: "8px 0" }}>No consent recorded.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", margin: "12px 0" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
                {["Who", "How", "Date", "Scope", "Reference", "Status"].map((h) => <th key={h} scope="col" style={{ padding: "6px 8px 6px 0" }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {(consents ?? []).map((c) => (
                <tr key={c.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                  <td style={{ padding: "6px 8px 6px 0" }}>{c.who}{c.is_minor && <span className="small"> (minor; guardian {c.guardian_name})</span>}</td>
                  <td style={{ padding: "6px 8px 6px 0" }}>{c.how}</td>
                  <td style={{ padding: "6px 8px 6px 0" }}>{c.consented_on}</td>
                  <td style={{ padding: "6px 8px 6px 0" }}>{c.scope}</td>
                  <td style={{ padding: "6px 8px 6px 0" }}>{c.reference}</td>
                  <td style={{ padding: "6px 8px 6px 0" }}>{c.withdrawn_at ? `Withdrawn ${new Date(c.withdrawn_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}` : "Valid"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Always mounted, so its report survives the page refresh that follows a withdrawal. */}
        <div style={{ marginTop: "20px" }}>
          {staff.role === "administrator" ? (
            <WithdrawConsent available={m.consent_status === "held"} filesLeft={Boolean(m.public_path)} action={withdrawConsent.bind(null, m.id)} />
          ) : (
            m.consent_status === "held" && <p className="small">Only an administrator can withdraw consent. If the person has withdrawn it, tell an administrator.</p>
          )}
        </div>
        {m.consent_status !== "held" && (
          <form action={addConsent.bind(null, m.id)} style={{ maxWidth: "760px", marginTop: "16px" }}>
            <h3 className="h-sm">Record consent</h3>
            <p className="small" style={{ margin: "4px 0 12px" }}>The person shown (or, for a place or object, the owner or photographer) and how they agreed.</p>
            {[
              ["who", "Who gave consent", "text"],
              ["how", "How (e.g. signed form, recorded verbal)", "text"],
              ["consented_on", "Date", "date"],
              ["scope", "Scope (where and how it may be used)", "text"],
              ["reference", "Reference (form number or file name)", "text"],
            ].map(([n, label, type]) => (
              <div key={n} className="field">
                <label htmlFor={`c-${n}`}>{label}</label>
                <input id={`c-${n}`} name={n} type={type} required />
              </div>
            ))}
            <div className="field">
              <label style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input type="checkbox" name="is_minor" style={{ width: "auto" }} /> The person is under 18
              </label>
            </div>
            <div className="field">
              <label htmlFor="c-guardian">Parent or guardian (required for a minor)</label>
              <input id="c-guardian" name="guardian_name" />
            </div>
            <Button type="submit" sm>Record consent</Button>
          </form>
        )}
      </section>

      <section aria-labelledby="usage" style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" }}>
        <h2 id="usage" className="h-sm">Where it is used</h2>
        {usagesError ? (
          <p className="small" role="alert" style={{ marginTop: "8px", color: "var(--coral-ink)" }}>Could not check where this image is used. Reload the page to try again.</p>
        ) : (usages ?? []).length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>{staff.role === "administrator" ? "Not used anywhere yet." : "Not used on the site. Only administrators see whether receipts use it."}</p>
        ) : (
          <ul style={{ marginTop: "8px" }}>{(usages ?? []).map((u) => <li key={`${u.entity_type}-${u.entity_id}-${u.slot}`}>{usageText(u)}</li>)}</ul>
        )}
      </section>
    </>
  );
}
