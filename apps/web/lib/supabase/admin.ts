import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, supabaseConfig } from "./public";
import { endWithBrowser } from "./session-cookie";

/*
 * Admin sessions (TDD §9.2). The admin runs as the signed-in staff member with
 * the publishable key: the database decides what they may see and change
 * (RLS, and `app.staff_role()` requires a two-step `aal2` session). The
 * privileged key is never used here.
 */

export type StaffRole = "administrator" | "editor";
export type Staff = { id: string; email: string; displayName: string; role: StaffRole };

/** A Supabase client bound to the request's session cookies (server components and actions). */
export async function adminDb() {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured for this environment");
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: SESSION_COOKIE,
    cookies: {
      getAll: () => store.getAll(),
      // Server components cannot set cookies; middleware refreshes the session instead.
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, endWithBrowser(options));
        } catch {}
      },
    },
  });
}

/**
 * The signed-in staff member, or a redirect: no session → sign-in; password
 * only → two-step; two-step but no active staff row → no access.
 */
export async function requireStaff(role?: StaffRole): Promise<Staff> {
  if (!supabaseConfig()) redirect("/admin/sign-in"); // the sign-in page explains it is unavailable here
  const db = await adminDb();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) redirect("/admin/sign-in");
  const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect("/admin/two-step");
  // RLS returns staff rows only to an active staff member in an aal2 session.
  const { data: row } = await db
    .from("admin_users")
    .select("id, email, display_name, role")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (!row) redirect("/admin/no-access");
  if (role === "administrator" && row.role !== "administrator") redirect("/admin/no-access");
  return { id: row.id, email: row.email, displayName: row.display_name, role: row.role };
}
