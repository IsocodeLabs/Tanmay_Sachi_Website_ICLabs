import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { mediaOptions } from "../../media/options";
import { saveDocument } from "../actions";
import { DOCUMENT_TRANSLATED, documentFields } from "../fields";

export const metadata: Metadata = { title: "New document" };

export default async function NewDocumentPage() {
  await requireStaff();
  const media = await mediaOptions(await adminDb());
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New document</h1>
      <ContentForm action={saveDocument.bind(null, null)} initial={{ kind: "annual_report" }} fields={documentFields(media)} translated={DOCUMENT_TRANSLATED} />
    </>
  );
}
