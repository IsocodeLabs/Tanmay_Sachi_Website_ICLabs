import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Media" };

const CONSENT = { missing: "No consent", held: "Consent held", withdrawn: "Consent withdrawn" } as const;

export default async function MediaPage() {
  await requireStaff();
  const db = await adminDb();
  const { data: rows, error } = await db
    .from("media")
    .select("id, storage_path, alt_text, album, consent_status, is_published")
    .order("created_at", { ascending: false })
    .limit(200);
  const { data: signed } = rows?.length ? await db.storage.from("media-private").createSignedUrls(rows.map((r) => r.storage_path), 600) : { data: [] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Media</h1>
        <Link className="btn" href="/admin/media/new">Upload</Link>
      </div>
      <p className="small" style={{ margin: "8px 0 24px" }}>
        An image is public only when a named consent is on file and it is published. Withdrawing consent removes it everywhere.
      </p>
      {error && <p role="alert" className="small">Could not load media.</p>}
      {rows?.length === 0 && <p className="lede">No images yet.</p>}
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "20px" }}>
        {(rows ?? []).map((m) => (
          <li key={m.id}>
            <Link href={`/admin/media/${m.id}`} style={{ display: "block" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, short-lived */}
              <img src={urlFor.get(m.storage_path) ?? ""} alt={(m.alt_text as { en: string }).en} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", background: "var(--rule)" }} />
              <span className="small" style={{ display: "block", marginTop: "6px" }}>
                {m.is_published ? "Published" : "Draft"} · {CONSENT[m.consent_status as keyof typeof CONSENT]}{m.album ? ` · ${m.album}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
