import type { Metadata } from "next";
import { Button } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { saveSetting, setFlag } from "./actions";
import { FLAG_LABEL, INTEGRATIONS, SETTINGS, isSet, type SettingKey } from "./fields";

export const metadata: Metadata = { title: "Settings" };

type Flag = { key: string; enabled: boolean; note: string | null; updated_at: string; admin_users: { display_name: string } | null };

const FLASH: Record<string, string> = { flag: "Switch changed.", setting: "Setting saved." };
const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;
const section = { borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" } as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStaff("administrator");
  const sp = await searchParams;
  const db = await adminDb();
  const [{ data: flags }, { data: settings }] = await Promise.all([
    db.from("feature_flags").select("key, enabled, note, updated_at, admin_users(display_name)").order("key"),
    db.from("site_settings").select("key, value").in("key", Object.keys(SETTINGS)),
  ]);
  const value = Object.fromEntries((settings ?? []).map((s) => [s.key, typeof s.value === "string" ? s.value : JSON.stringify(s.value)]));
  const flash = Object.keys(FLASH).find((k) => sp[k]);

  return (
    <>
      <h1 className="h-xl">Settings</h1>
      <p className="small" style={{ margin: "8px 0 0" }}>Administrators only.</p>
      {flash && <p className="small" role="status">{FLASH[flash]}</p>}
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
                {missing.length > 0 && <p className="small">Needs: {missing.map((v) => (v.endsWith("_") ? `${v}*` : v)).join(", ")}</p>}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="site" style={section}>
        <h2 id="site" className="h-sm">Site settings</h2>
        {(Object.keys(SETTINGS) as SettingKey[]).map((key) => (
          <form key={key} action={saveSetting.bind(null, key)} style={{ maxWidth: "560px", marginTop: "12px" }}>
            <div className="field">
              <label htmlFor={`s-${key}`}>{SETTINGS[key].label}</label>
              <p className="small" id={`h-${key}`}>{SETTINGS[key].hint}</p>
              <input id={`s-${key}`} name="value" defaultValue={value[key] ?? ""} aria-describedby={`h-${key}`} />
            </div>
            <Button type="submit" sm>Save</Button>
          </form>
        ))}
      </section>
    </>
  );
}
