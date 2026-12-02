import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { saveScheme } from "../actions";
import { SCHEME_FIELDS, SCHEME_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "New scheme" };

export default async function NewSchemePage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New scheme</h1>
      <ContentForm action={saveScheme.bind(null, null)} initial={{ status: "open", state: "central", fields: "{}" }} fields={SCHEME_FIELDS} translated={SCHEME_TRANSLATED} />
    </>
  );
}
