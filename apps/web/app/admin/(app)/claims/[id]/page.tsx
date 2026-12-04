import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { saveClaim } from "../actions";
import { CLAIM_FIELDS, CLAIM_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "Edit claim" };

type Bilingual = { en?: string; hi?: string } | null;

export default async function EditClaimPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const { saved } = await searchParams;
  const { data: c } = await (await adminDb()).from("unproven_claims").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const claim = c.claim as Bilingual;
  const why = c.why as Bilingual;
  const initial = {
    position: String(c.position),
    expected_by: c.expected_by ?? "",
    is_published: c.is_published ? "on" : "",
    en_claim: claim?.en ?? "",
    hi_claim: claim?.hi ?? "",
    en_why: why?.en ?? "",
    hi_why: why?.hi ?? "",
  };
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>Edit claim</h1>
      {saved && <p className="small" role="status" style={{ marginBottom: "16px" }}>Saved.</p>}
      <ContentForm action={saveClaim.bind(null, c.id)} initial={initial} fields={CLAIM_FIELDS} translated={CLAIM_TRANSLATED} submitLabel="Save" />
    </>
  );
}
