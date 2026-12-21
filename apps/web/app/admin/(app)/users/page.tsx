import type { Metadata } from "next";
import { Button } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { addStaff, saveUser } from "./actions";

export const metadata: Metadata = { title: "Users" };

const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "middle" } as const;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const me = await requireStaff("administrator");
  const { error, saved } = await searchParams;
  const { data: users } = await (await adminDb())
    .from("admin_users")
    .select("id, email, display_name, role, is_active")
    .order("is_active", { ascending: false })
    .order("display_name");

  return (
    <>
      <h1 className="h-xl">Users</h1>
      {saved && <p className="small" role="status">Saved.</p>}
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "20px" }}>
        <thead>
          <tr style={{ textAlign: "left" }}>
            <th scope="col" style={cell}>Name</th>
            <th scope="col" style={cell}>Email</th>
            <th scope="col" style={cell}>Role and access</th>
          </tr>
        </thead>
        <tbody>
          {(users ?? []).map((u) =>
            u.id === me.id ? (
              <tr key={u.id}>
                <td style={cell}>{u.display_name} (you)</td>
                <td style={cell}>{u.email}</td>
                <td style={cell} className="small">Administrator. Another administrator must change your own role or access.</td>
              </tr>
            ) : (
              <tr key={u.id}>
                <td style={cell}>{u.display_name}</td>
                <td style={cell}>{u.email}</td>
                <td style={cell}>
                  <form action={saveUser.bind(null, u.id)} style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                    <label className="sr-only" htmlFor={`role-${u.id}`}>Role for {u.display_name}</label>
                    <select id={`role-${u.id}`} name="role" defaultValue={u.role} style={{ width: "auto" }}>
                      <option value="editor">Editor</option>
                      <option value="administrator">Administrator</option>
                    </select>
                    <label className="small" style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                      <input type="checkbox" name="is_active" defaultChecked={u.is_active} style={{ width: "auto" }} /> Active<span className="sr-only"> ({u.display_name})</span>
                    </label>
                    <Button type="submit" sm ghost>Save<span className="sr-only"> {u.display_name}</span></Button>
                  </form>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>

      <section aria-labelledby="invite" style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px", maxWidth: "720px" }}>
        <h2 id="invite" className="h-sm">Adding someone</h2>
        <p style={{ marginTop: "8px" }}>
          Accounts are created in the Supabase dashboard, not here, so this site never holds the key that can create them (TDD §2.2).
        </p>
        <ol style={{ marginTop: "8px" }}>
          <li>In the Supabase dashboard, open Authentication, then Users, and choose Invite user. Enter their work email.</li>
          <li>Add them to the staff list below with the same email and a role.</li>
          <li>They open the link in the invitation email, choose a password and set up two-step sign-in. Until then they cannot see anything.</li>
          <li>If the link has expired, they choose “Forgotten your password?” on the sign-in page to get a new one.</li>
        </ol>
        <p className="small" style={{ marginTop: "8px" }}>Deactivating someone here stops their access at once; their name stays on what they made.</p>

        <form action={addStaff} style={{ marginTop: "20px" }}>
          <h3 className="h-sm">Add to the staff list</h3>
          <div className="field">
            <label htmlFor="n-email">Email they were invited with</label>
            <input id="n-email" name="email" type="email" required autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="n-name">Name shown to colleagues</label>
            <input id="n-name" name="name" required maxLength={120} />
          </div>
          <div className="field">
            <label htmlFor="n-role">Role</label>
            <select id="n-role" name="role" defaultValue="editor">
              <option value="editor">Editor</option>
              <option value="administrator">Administrator</option>
            </select>
          </div>
          <Button type="submit" sm>Add</Button>
        </form>
      </section>
    </>
  );
}
