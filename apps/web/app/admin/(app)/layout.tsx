import Link from "next/link";
import { AdminBack, AdminNav } from "@/components/admin/admin-nav";
import { SignOutButton } from "@/components/admin/auth-forms";
import { requireStaff } from "@/lib/supabase/admin";
import { supabaseConfig } from "@/lib/supabase/public";

const ROLE_LABEL = { administrator: "Administrator", editor: "Editor" } as const;

// Every page under here needs an active staff member signed in with two-step verification.
export default async function AdminAppLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const config = supabaseConfig()!;
  return (
    <div className="adm">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="adm-side">
        <div className="adm-brand">
          <Link href="/admin">
            <strong>Tanmaysaachi admin</strong>
          </Link>
          <a href="/" className="small" target="_blank" rel="noreferrer">
            View site ↗
          </a>
        </div>
        <AdminNav isAdmin={staff.role === "administrator"} />
        <div className="adm-user small">
          <span>
            {staff.displayName} · {ROLE_LABEL[staff.role]}
          </span>
          <Link href="/admin/password">Change password</Link>
          <SignOutButton config={config} />
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="adm-main">
        <AdminBack />
        {children}
      </main>
    </div>
  );
}
