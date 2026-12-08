import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { saveMetric } from "../actions";
import { METRIC_FIELDS, METRIC_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "Edit metric" };

export default async function EditMetricPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const { saved } = await searchParams;
  const { data: m } = await (await adminDb())
    .from("metrics")
    .select("*, verifier:admin_users!verified_by(display_name)")
    .eq("id", id)
    .maybeSingle();
  if (!m) notFound();
  const label = m.label as { en?: string; hi?: string } | null;
  const initial = {
    key: m.key,
    value: m.value === null ? "" : String(m.value),
    unit: m.unit ?? "",
    source_name: m.source_name ?? "",
    source_url: m.source_url ?? "",
    verified: m.verified_at ? "on" : "",
    is_published: m.is_published ? "on" : "",
    en_label: label?.en ?? "",
    hi_label: label?.hi ?? "",
  };
  const verifier = (m.verifier as { display_name: string } | null)?.display_name;
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>Edit metric</h1>
      {m.verified_at && (
        <p className="small" style={{ marginBottom: "8px" }}>
          Checked {new Date(m.verified_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}{verifier ? ` by ${verifier}` : ""}. Changing the value or source records a new check.
        </p>
      )}
      {saved && <p className="small" role="status" style={{ marginBottom: "16px" }}>Saved.</p>}
      <ContentForm action={saveMetric.bind(null, m.id)} initial={initial} fields={METRIC_FIELDS} translated={METRIC_TRANSLATED} submitLabel="Save" />
    </>
  );
}
