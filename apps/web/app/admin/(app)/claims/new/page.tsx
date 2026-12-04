import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { saveClaim } from "../actions";
import { CLAIM_FIELDS, CLAIM_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "New claim" };

export default async function NewClaimPage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New claim</h1>
      <ContentForm action={saveClaim.bind(null, null)} initial={{ position: "0" }} fields={CLAIM_FIELDS} translated={CLAIM_TRANSLATED} />
    </>
  );
}
