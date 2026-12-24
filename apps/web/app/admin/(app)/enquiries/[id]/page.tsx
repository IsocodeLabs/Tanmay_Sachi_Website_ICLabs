import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { deleteEnquiry, updateEnquiry } from "../actions";
import { about, staffNames, STATUSES, type Lead } from "../data";

export const metadata: Metadata = { title: "Enquiry" };

export default async function EnquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const me = await requireStaff();
  const { id } = await params;
  const { saved, error } = await searchParams;
  const db = await adminDb();
  const [{ data: l }, staff] = await Promise.all([db.from("leads").select("*").eq("id", id).maybeSingle<Lead>(), staffNames(db)]);
  if (!l) notFound();

  return (
    <>
      <h1 className="h-xl">{l.name}</h1>
      <p className="small" style={{ margin: "6px 0 20px" }}>
        {about(l)} · received {new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} from {l.source_page} · notice version {l.consent_notice_version}
      </p>
      {saved && <p className="small" role="status">Saved.</p>}
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}
      <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 16px", margin: "16px 0 24px" }}>
        {l.organisation && (<><dt className="small">Organisation</dt><dd>{l.organisation}</dd></>)}
        {l.email && (<><dt className="small">Email</dt><dd><a href={`mailto:${l.email}`}>{l.email}</a></dd></>)}
        {l.phone && (<><dt className="small">Phone</dt><dd><a href={`tel:${l.phone}`}>{l.phone}</a></dd></>)}
        {l.callback_time && (<><dt className="small">Good time to call</dt><dd>{l.callback_time === "any" ? "Any time" : l.callback_time[0]?.toUpperCase() + l.callback_time.slice(1)}</dd></>)}
      </dl>
      {l.message ? (
        <div style={{ whiteSpace: "pre-wrap", border: "1px solid var(--rule)", padding: "16px", maxWidth: "70ch" }}>{l.message}</div>
      ) : (
        <p className="small">No message: the callback form does not ask for one.</p>
      )}

      <form action={updateEnquiry.bind(null, l.id)} style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap", marginTop: "24px" }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={l.status}>
            {STATUSES.map(([v, lab]) => (
              <option key={v} value={v}>{lab}</option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="assigned_owner">Owner</label>
          <select id="assigned_owner" name="assigned_owner" defaultValue={l.assigned_owner ?? ""}>
            <option value="">Nobody yet</option>
            {staff.filter((s) => s.is_active || s.id === l.assigned_owner).map((s) => (
              <option key={s.id} value={s.id}>{s.display_name}</option>
            ))}
          </select>
        </div>
        <Button type="submit" sm>Save</Button>
      </form>
      {l.enquiry_type === "volunteering" && !l.callback_time && (
        <p className="small" style={{ marginTop: "8px" }}>If this person joins you, choose Placed as volunteer. Other volunteer applications are deleted a year after they arrive once an administrator turns that on.</p>
      )}

      <section aria-labelledby="delete" style={{ borderTop: "1px solid var(--rule)", paddingTop: "20px", marginTop: "40px" }}>
        <h2 id="delete" className="h-sm">Delete on request</h2>
        {me.role === "administrator" ? (
          <form action={deleteEnquiry.bind(null, l.id)} style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", marginTop: "8px" }}>
            <label className="small" style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              <input type="checkbox" name="confirm" required style={{ width: "auto" }} />
              They asked for their details to be deleted (DPDP Act)
            </label>
            <Button type="submit" ghost sm>Delete enquiry</Button>
          </form>
        ) : (
          <p className="small" style={{ marginTop: "8px" }}>Only an administrator can delete an enquiry. If the person asks to be deleted, tell an administrator.</p>
        )}
      </section>
    </>
  );
}
