import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { about, KINDS, listLeads, staffNames, STATUSES, TYPE_LABEL } from "./data";

export const metadata: Metadata = { title: "Enquiries" };

const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; kind?: string; deleted?: string }> }) {
  await requireStaff();
  const { deleted, ...filters } = await searchParams;
  const db = await adminDb();
  const [{ leads, error }, staff] = await Promise.all([listLeads(db, filters), staffNames(db)]);
  const owner = new Map(staff.map((s) => [s.id, s.display_name]));
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Enquiries</h1>
        <a className="btn ghost sm" href={`/admin/enquiries/export${query ? `?${query}` : ""}`}>
          Export CSV
        </a>
      </div>
      {deleted && <p className="small" role="status">Enquiry deleted.</p>}
      <form method="get" style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap", margin: "20px 0" }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={filters.status ?? ""}>
            <option value="">All</option>
            {STATUSES.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="type">About</label>
          <select id="type" name="type" defaultValue={filters.type ?? ""}>
            <option value="">All</option>
            {Object.entries(TYPE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="kind">Show</label>
          <select id="kind" name="kind" defaultValue={filters.kind ?? ""}>
            <option value="">Enquiries and callbacks</option>
            {KINDS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <button className="btn sm" type="submit">Filter</button>
      </form>
      {error && <p role="alert" className="small">Could not load enquiries.</p>}
      {leads.length === 0 && !error && <p className="lede">No enquiries match.</p>}
      {leads.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Received</th>
              <th scope="col" style={cell}>From</th>
              <th scope="col" style={cell}>About</th>
              <th scope="col" style={cell}>Status</th>
              <th scope="col" style={cell}>Owner</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                <td style={cell}>{new Date(l.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td style={cell}>
                  <Link href={`/admin/enquiries/${l.id}`}>{l.name}</Link>
                  {l.organisation && <span className="small"> · {l.organisation}</span>}
                </td>
                <td style={cell}>{about(l)}</td>
                <td style={cell}>{STATUSES.find(([s]) => s === l.status)?.[1] ?? l.status}</td>
                <td style={cell}>{l.assigned_owner ? owner.get(l.assigned_owner) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
