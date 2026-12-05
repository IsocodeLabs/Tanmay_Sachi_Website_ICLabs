import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "What we haven't proven" };

const cell = { padding: "10px 8px 10px 0", borderBottom: "1px solid var(--rule)" } as const;

export default async function ClaimsPage() {
  await requireStaff();
  const { data, error } = await (await adminDb())
    .from("unproven_claims")
    .select("id, claim, position, expected_by, is_published")
    .order("position")
    .order("created_at");
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">What we haven&apos;t proven</h1>
        <Link className="btn" href="/admin/claims/new">New claim</Link>
      </div>
      {error && <p role="alert" className="small">Could not load claims.</p>}
      {data?.length === 0 && <p className="lede" style={{ marginTop: "24px" }}>No claims yet.</p>}
      {data && data.length > 0 && (
        <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Order</th>
              <th scope="col" style={cell}>Claim</th>
              <th scope="col" style={cell}>Expected by</th>
              <th scope="col" style={cell}>Public</th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.id}>
                <td style={cell}>{c.position}</td>
                <td style={cell}>
                  <Link href={`/admin/claims/${c.id}`}>{(c.claim as { en?: string } | null)?.en ?? "Untitled"}</Link>
                </td>
                <td style={cell}>{c.expected_by ?? "—"}</td>
                <td style={cell}>{c.is_published ? "Published" : "Draft"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
