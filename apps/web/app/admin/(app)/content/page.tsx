import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Organisation content" };

type Bi = { en?: string; hi?: string } | null;
type Row = { key: string; cells: ReactNode[] };

const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;
const section = { borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" } as const;
const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "—");
const state = (r: { is_published: boolean }) => (r.is_published ? "Published" : "Draft");
const media = (id: string | null) => (id ? <Link href={`/admin/media/${id}`}>View</Link> : "None");
// English shown; Hindi is never filled in here, only reported missing.
const bi = (j: Bi) => (
  <>
    {j?.en || "—"}
    {!j?.hi && <span className="small" style={{ display: "block" }}>Hindi missing</span>}
  </>
);

// Every credential the schema knows; a key with no row is simply not held.
const CREDENTIALS = [["12ab", "12A / 12AB"], ["80g", "80G"], ["csr1", "CSR-1"], ["fcra", "FCRA"], ["cin", "CIN"], ["pan", "PAN"], ["section8", "Section 8 licence"], ["ngo_darpan", "NGO Darpan ID"]] as const;

function List({ id, title, head, rows, empty }: { id: string; title: string; head: string[]; rows: Row[]; empty: string }) {
  return (
    <section aria-labelledby={id} style={section}>
      <h2 id={id} className="h-sm">{title} ({rows.length})</h2>
      {rows.length === 0 ? (
        <p className="small" style={{ marginTop: "8px" }}>{empty}</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "8px" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              {head.map((h) => <th key={h} scope="col" style={cell}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                {r.cells.map((c, i) => <td key={i} style={cell}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

type Pillar = { id: string; slug: string; status: string; is_published: boolean; hero_media_id: string | null; pillar_translations: { locale: string; title: string }[] };
type Metric = { id: string; key: string; label: Bi; value: number | null; unit: string | null; source_name: string | null; source_url: string | null; verified_at: string | null; is_published: boolean; verifier: { display_name: string } | null };

export default async function ContentPage() {
  await requireStaff();
  const db = await adminDb();
  const [pillars, team, values, documents, credentials, metrics, claims] = await Promise.all([
    db.from("pillars").select("id, slug, status, is_published, hero_media_id, pillar_translations(locale, title)").order("position"),
    db.from("team_members").select("id, name, role, is_grievance_officer, photo_media_id, is_published").order("position"),
    db.from("values").select("id, title, is_published").order("position"),
    db.from("documents").select("id, kind, title, period, file_path, is_published").order("created_at", { ascending: false }),
    db.from("credentials").select("key, value, granted_at, is_granted, certificate_media_id"),
    db.from("metrics").select("id, key, label, value, unit, source_name, source_url, verified_at, is_published, verifier:admin_users!verified_by(display_name)").order("key"),
    db.from("unproven_claims").select("id, claim, why, is_published").order("position"),
  ]);
  const held = new Map((credentials.data ?? []).map((c) => [c.key as string, c]));

  return (
    <>
      <h1 className="h-xl">Organisation content</h1>
      <p className="small" style={{ marginTop: "8px" }}>
        Loaded by the development team on the Foundation&apos;s instruction (Phase 1). Pillars, documents, metrics and unproven claims are edited from their own pages in the menu; the rest is read-only here.
      </p>

      <List id="pillars" title="Pillars" head={["Title", "Slug", "Status", "Hero image", "State"]} empty="No pillars loaded yet."
        rows={((pillars.data ?? []) as unknown as Pillar[]).map((p) => {
          const t = (l: string) => p.pillar_translations.find((x) => x.locale === l)?.title;
          return { key: p.id, cells: [bi({ en: t("en"), hi: t("hi") }), p.slug, p.status, media(p.hero_media_id), state(p)] };
        })} />

      <List id="team" title="Team members" head={["Name", "Role", "Grievance officer", "Photo", "State"]} empty="No team members loaded yet."
        rows={(team.data ?? []).map((m) => ({ key: m.id, cells: [m.name, bi(m.role as Bi), m.is_grievance_officer ? "Yes" : "No", media(m.photo_media_id), state(m)] }))} />

      <List id="values" title="Values" head={["Title", "State"]} empty="No values loaded yet."
        rows={(values.data ?? []).map((v) => ({ key: v.id, cells: [bi(v.title as Bi), state(v)] }))} />

      <List id="documents" title="Documents" head={["Title", "Kind", "Period", "File", "State"]} empty="No documents loaded yet."
        rows={(documents.data ?? []).map((d) => ({ key: d.id, cells: [bi(d.title as Bi), String(d.kind).replace(/_/g, " "), d.period ?? "—", d.file_path ? <Link href={`/admin/documents/${d.id}`}>PDF</Link> : "None", state(d)] }))} />

      <List id="credentials" title="Credentials" head={["Credential", "Held", "Number", "Granted", "Certificate"]} empty=""
        rows={CREDENTIALS.map(([key, label]) => {
          const c = held.get(key);
          return { key, cells: c?.is_granted
            ? [label, "Held", c.value, date(c.granted_at), media(c.certificate_media_id)]
            : [label, "Not held", "—", "—", "—"] };
        })} />

      <List id="metrics" title="Metrics" head={["Metric", "Value", "Source", "Verified", "Verified by", "State"]} empty="No metrics loaded yet."
        rows={((metrics.data ?? []) as unknown as Metric[]).map((m) => ({ key: m.id, cells: [
          <>{m.key}{m.label && <span className="small" style={{ display: "block" }}>{bi(m.label)}</span>}</>,
          // Commitment 1: an unverified figure is never shown as a number.
          m.verified_at && m.value !== null ? `${m.value}${m.unit ? ` ${m.unit}` : ""}` : "—",
          m.source_name ? (m.source_url ? <a href={m.source_url} rel="noopener noreferrer" target="_blank">{m.source_name}</a> : m.source_name) : "—",
          date(m.verified_at),
          m.verifier?.display_name ?? "—",
          state(m),
        ] }))} />

      <List id="claims" title="What we haven't proven" head={["Claim", "Why not yet", "State"]} empty="No unproven claims loaded yet."
        rows={(claims.data ?? []).map((c) => ({ key: c.id, cells: [bi(c.claim as Bi), c.why ? bi(c.why as Bi) : "—", state(c)] }))} />
    </>
  );
}
