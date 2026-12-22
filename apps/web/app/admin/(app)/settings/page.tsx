import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { Button } from "@/components/ui/primitives";
import { ENQUIRY_TYPES } from "@/lib/forms/client";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { staffNames } from "../enquiries/data";
import { saveRetention, setEnquiryRoutes, setFlag } from "./actions";
import { FLAG_LABEL, INTEGRATIONS, isSet, RETENTION_FIELDS } from "./fields";

export const metadata: Metadata = { title: "Settings" };

type Flag = { key: string; enabled: boolean; note: string | null; updated_at: string; admin_users: { display_name: string } | null };
type Kept = { value: Record<string, number>; updated_at: string; admin_users: { display_name: string } | null };

const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;
const section = { borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" } as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStaff("administrator");
  const sp = await searchParams;
  const db = await adminDb();
  const [{ data: flags }, { data: kept }, { data: routes, error: routesError }, staff] = await Promise.all([
    db.from("feature_flags").select("key, enabled, note, updated_at, admin_users(display_name)").order("key"),
    db.from("site_settings").select("value, updated_at, admin_users(display_name)").eq("key", "retention_days").maybeSingle<Kept>(),
    // Before migration 0043 this table does not exist, and the section says it cannot be used.
    db.from("enquiry_routes").select("enquiry_type, owner_id"),
    staffNames(db),
  ]);
  const receiver = new Map((routes ?? []).map((r) => [r.enquiry_type, r.owner_id]));

  return (
    <>
      <h1 className="h-xl">Settings</h1>
      <p className="small" style={{ margin: "8px 0 0" }}>Administrators only.</p>
      {sp.flag && <p className="small" role="status">Switch changed.</p>}
      {sp.saved && <p className="small" role="status">Saved.</p>}
      {sp.routes && <p className="small" role="status">Enquiry receivers saved.</p>}
      {sp.error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{sp.error}</p>}

      <section aria-labelledby="flags" style={section}>
        <h2 id="flags" className="h-sm">Feature switches</h2>
        <p className="small" style={{ margin: "4px 0 12px" }}>Each change needs a one-line reason, kept with who made it and when.</p>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Switch</th>
              <th scope="col" style={cell}>State</th>
              <th scope="col" style={cell}>Last change</th>
              <th scope="col" style={cell}>Change</th>
            </tr>
          </thead>
          <tbody>
            {((flags ?? []) as unknown as Flag[]).map((f) => (
              <tr key={f.key}>
                <td style={cell}>{FLAG_LABEL[f.key] ?? f.key}<br /><code className="small">{f.key}</code></td>
                <td style={cell}><strong>{f.enabled ? "On" : "Off"}</strong></td>
                <td style={cell} className="small">
                  {f.admin_users ? `${f.admin_users.display_name}, ${new Date(f.updated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}: ${f.note ?? ""}` : "Not changed since set-up."}
                </td>
                <td style={cell}>
                  <form action={setFlag.bind(null, f.key, !f.enabled)} style={{ display: "flex", gap: "8px", alignItems: "end", flexWrap: "wrap" }}>
                    <div className="field" style={{ margin: 0 }}>
                      <label htmlFor={`r-${f.key}`} className="small">Reason<span className="sr-only"> for changing {f.key}</span></label>
                      <input id={`r-${f.key}`} name="reason" required maxLength={200} />
                    </div>
                    <Button type="submit" sm ghost={f.enabled}>{f.enabled ? "Turn off" : "Turn on"}</Button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="keep" style={section}>
        <h2 id="keep" className="h-sm">How long details are kept</h2>
        <p className="small" style={{ margin: "4px 0 12px", maxWidth: "70ch" }}>
          Used only while the switch <code>retention_job</code> is on. Volunteer applications are deleted one year after they arrive, as the privacy policy says, unless
          their status is Placed as volunteer. For the rest the policy gives no number of days: type the Foundation&rsquo;s decision, from 7 to 3650 days, or leave a box empty to
          keep those details. Gifts, receipts and the details of people who paid are never deleted.
        </p>
        {kept && (
          <p className="small" style={{ margin: "0 0 12px" }}>
            Last change: {kept.admin_users?.display_name ?? "unknown"}, {new Date(kept.updated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
          </p>
        )}
        <ContentForm
          action={saveRetention}
          initial={Object.fromEntries(Object.entries(kept?.value ?? {}).map(([k, v]) => [k, String(v)]))}
          fields={RETENTION_FIELDS}
          translated={[]}
        />
      </section>

      <section aria-labelledby="routes" style={section}>
        <h2 id="routes" className="h-sm">Who receives enquiries</h2>
        <p className="small" style={{ margin: "4px 0 12px" }}>
          A new enquiry or callback gets this person as its owner, and the notice email goes to them. With nobody chosen, or someone no longer active, it has no owner and the notice goes to the shared address.
        </p>
        {/* An empty staff list means it failed to load (the reader is on it); saving the form then would erase every choice. */}
        {routesError || !staff.length ? (
          <p className="small" role="alert">Could not load this setting. If it keeps happening, tell the development team.</p>
        ) : (
          <form action={setEnquiryRoutes} style={{ maxWidth: "480px" }}>
            {ENQUIRY_TYPES.map(([type, label]) => (
              <div className="field" key={type}>
                <label htmlFor={`to-${type}`}>{label}</label>
                <select id={`to-${type}`} name={type} defaultValue={receiver.get(type) ?? ""}>
                  <option value="">Nobody chosen</option>
                  {staff.filter((s) => s.is_active || s.id === receiver.get(type)).map((s) => (
                    <option key={s.id} value={s.id}>{s.display_name}{s.is_active ? "" : " (no longer active)"}</option>
                  ))}
                </select>
              </div>
            ))}
            <Button type="submit" sm>Save receivers</Button>
          </form>
        )}
      </section>

      <section aria-labelledby="integrations" style={section}>
        <h2 id="integrations" className="h-sm">Integrations</h2>
        <p className="small" style={{ margin: "4px 0 12px" }}>
          Shows whether the configuration is present on this server. Values are never shown, and presence does not mean the connection has been tested.
        </p>
        <ul style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "16px", listStyle: "none", padding: 0 }}>
          <li style={{ border: "1px solid var(--rule)", padding: "16px" }}>
            <strong>Supabase</strong>
            <p className="small">Database and sign-in</p>
            <p>Connected</p>
          </li>
          {INTEGRATIONS.map(([name, vars, purpose]) => {
            const missing = vars.filter((v) => !isSet(v));
            return (
              <li key={name} style={{ border: "1px solid var(--rule)", padding: "16px" }}>
                <strong>{name}</strong>
                <p className="small">{purpose}</p>
                <p>{missing.length === 0 ? "Configured" : "Not configured"}</p>
                {missing.length > 0 && <p className="small">Needs: {missing.join(", ")}</p>}
              </li>
            );
          })}
        </ul>
      </section>

    </>
  );
}
