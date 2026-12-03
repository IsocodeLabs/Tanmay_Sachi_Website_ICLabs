import type { Metadata } from "next";
import Link from "next/link";
import { ENQUIRY_TYPES } from "@/lib/forms/enquiry";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { age } from "./schemes/fields";

export const metadata: Metadata = { title: "Dashboard" };

const TYPE_LABEL = Object.fromEntries(ENQUIRY_TYPES) as Record<string, string>;
const HEALTH = { unknown: "Not run yet", healthy: "Healthy", degraded: "Degraded", failing: "Failing" } as Record<string, string>;
const card = { border: "1px solid var(--rule)", padding: "20px" } as const;
const date = (d: string) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });

export default async function AdminHome() {
  await requireStaff();
  const db = await adminDb();
  const [{ count: openSignals }, { count: newLeads }, { data: schemes }, { data: leads }, { data: sources }] = await Promise.all([
    db.from("change_signals").select("id", { count: "exact", head: true }).eq("status", "open"),
    db.from("leads").select("id", { count: "exact", head: true }).eq("status", "new"),
    db.from("schemes").select("id, title, verified_at").eq("is_published", true),
    db.from("leads").select("id, name, enquiry_type, status, created_at").order("created_at", { ascending: false }).limit(5),
    db.from("sources").select("id, name, health_status, last_success_at, is_enabled").order("name"),
  ]);

  // Rendered per request, so the age is current.
  const now = Date.now();
  const due = (schemes ?? [])
    .map((s) => ({ ...s, age: age(s.verified_at, now) }))
    .filter((s) => s.age.flag)
    .sort((a, b) => (b.age.days ?? Infinity) - (a.age.days ?? Infinity));

  return (
    <>
      <h1 className="h-xl">Dashboard</h1>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", margin: "24px 0 40px" }}>
        <Link href="/admin/schemes/review" style={card}>
          <span className="h-lg" style={{ display: "block" }}>{openSignals ?? 0}</span>
          scheme changes waiting for review
        </Link>
        <Link href="/admin/schemes?stale=1" style={card}>
          <span className="h-lg" style={{ display: "block" }}>{due.length}</span>
          published schemes due for checking (75 days) or stale (90)
        </Link>
        <Link href="/admin/enquiries" style={card}>
          <span className="h-lg" style={{ display: "block" }}>{newLeads ?? 0}</span>
          new enquiries
        </Link>
      </div>

      <section aria-labelledby="due" style={{ marginBottom: "40px" }}>
        <h2 id="due" className="h-sm">Schemes to check</h2>
        {due.length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>Every published scheme was verified in the last 75 days.</p>
        ) : (
          <ul style={{ marginTop: "8px" }}>
            {due.slice(0, 10).map((s) => (
              <li key={s.id}><Link href={`/admin/schemes/${s.id}`}>{s.title}</Link> <span className="small">({s.age.label})</span></li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="recent" style={{ marginBottom: "40px" }}>
        <h2 id="recent" className="h-sm">Recent enquiries</h2>
        {(leads ?? []).length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>No enquiries yet.</p>
        ) : (
          <ul style={{ marginTop: "8px" }}>
            {(leads ?? []).map((l) => (
              <li key={l.id}>
                <Link href={`/admin/enquiries/${l.id}`}>{l.name}</Link>: {TYPE_LABEL[l.enquiry_type] ?? l.enquiry_type}{" "}
                <span className="small">({date(l.created_at)}, {l.status.replace("_", " ")})</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sources">
        <h2 id="sources" className="h-sm">Scheme sources</h2>
        {(sources ?? []).length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>
            No government sources are set up yet, so nothing is checked automatically. Schemes are added and verified by hand until the scheme engine runs.
          </p>
        ) : (
          <ul style={{ marginTop: "8px" }}>
            {(sources ?? []).map((s) => (
              <li key={s.id}>
                {s.name}: {s.is_enabled ? HEALTH[s.health_status] ?? s.health_status : "Switched off"}
                {s.last_success_at && <span className="small"> (last success {date(s.last_success_at)})</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
