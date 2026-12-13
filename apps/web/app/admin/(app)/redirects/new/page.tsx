import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { saveRedirect } from "../actions";
import { REDIRECT_FIELDS } from "../fields";

export const metadata: Metadata = { title: "New redirect" };

export default async function NewRedirectPage() {
  await requireStaff("administrator");
  return (
    <>
      <h1 className="h-xl">New redirect</h1>
      <ContentForm action={saveRedirect.bind(null, null)} initial={{ status_code: "308" }} fields={REDIRECT_FIELDS} translated={[]} submitLabel="Save redirect" />
    </>
  );
}
