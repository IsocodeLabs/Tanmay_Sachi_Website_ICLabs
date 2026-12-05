import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { mediaOptions } from "../../media/options";
import { saveDocument } from "../actions";
import { DOCUMENT_TRANSLATED, documentFields } from "../fields";

export const metadata: Metadata = { title: "Edit document" };

type Bilingual = { en?: string; hi?: string } | null;

export default async function EditDocumentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const { saved } = await searchParams;
  const db = await adminDb();
  const [{ data: d }, media] = await Promise.all([db.from("documents").select("*").eq("id", id).maybeSingle(), mediaOptions(db)]);
  if (!d) notFound();
  const title = d.title as Bilingual;
  const initial = {
    kind: d.kind,
    period: d.period ?? "",
    media_id: d.media_id ?? "",
    is_published: d.is_published ? "on" : "",
    en_title: title?.en ?? "",
    hi_title: title?.hi ?? "",
  };
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>{initial.en_title || "Document"}</h1>
      {saved && <p className="small" role="status" style={{ marginBottom: "16px" }}>Saved.</p>}
      <ContentForm action={saveDocument.bind(null, d.id)} initial={initial} fields={documentFields(media)} translated={DOCUMENT_TRANSLATED} submitLabel="Save" />
    </>
  );
}
