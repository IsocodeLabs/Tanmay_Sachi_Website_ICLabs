import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { saveRedirect } from "../actions";
import { REDIRECT_FIELDS } from "../fields";

export const metadata: Metadata = { title: "Edit redirect" };

export default async function EditRedirectPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("administrator");
  const { id } = await params;
  const { data: r } = await (await adminDb()).from("redirects").select("id, from_path, to_path, status_code, is_external").eq("id", id).maybeSingle();
  if (!r) notFound();
  const initial: Record<string, string> = { from_path: r.from_path, to_path: r.to_path, status_code: String(r.status_code), ...(r.is_external ? { is_external: "on" } : {}) };
  return (
    <>
      <h1 className="h-xl">Edit redirect</h1>
      <ContentForm action={saveRedirect.bind(null, r.id)} initial={initial} fields={REDIRECT_FIELDS} translated={[]} submitLabel="Save redirect" />
    </>
  );
}
