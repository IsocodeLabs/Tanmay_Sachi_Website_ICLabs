import type { Metadata } from "next";
import Link from "next/link";
import { METRICS } from "@/lib/content/queries";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Metrics" };

const cell = { padding: "10px 8px 10px 0", borderBottom: "1px solid var(--rule)" } as const;

export default async function MetricsPage() {
  await requireStaff();
  const { data, error } = await (await adminDb()).from("metrics").select("id, key, value, unit, verified_at, is_published");
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Metrics</h1>
        <Link className="btn" href="/admin/metrics/new">New metric</Link>
      </div>
      <p className="small" style={{ marginTop: "8px" }}>The figures on the home page. Each shows — until it is checked against its source and published.</p>
      {error && <p role="alert" className="small">Could not load metrics.</p>}
      <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ textAlign: "left" }}>
            <th scope="col" style={cell}>Figure</th>
            <th scope="col" style={cell}>Value</th>
            <th scope="col" style={cell}>Checked</th>
            <th scope="col" style={cell}>Public</th>
          </tr>
        </thead>
        <tbody>
          {METRICS.map(([key, label]) => {
            const m = data?.find((r) => r.key === key);
            return (
              <tr key={key}>
                <td style={cell}>{m ? <Link href={`/admin/metrics/${m.id}`}>{label}</Link> : label}</td>
                <td style={cell}>{m?.value != null ? `${m.value}${m.unit ? ` ${m.unit}` : ""}` : "—"}</td>
                <td style={cell}>{m?.verified_at ? new Date(m.verified_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</td>
                <td style={cell}>{m ? (m.is_published ? "Published" : "Draft") : "No record yet"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
