import Link from "next/link";
import { SignOutButton } from "@/components/admin/auth-forms";
import { requireStaff } from "@/lib/supabase/admin";
import { supabaseConfig } from "@/lib/supabase/public";

const ROLE_LABEL = { administrator: "Administrator", editor: "Editor" } as const;

// Every page under here needs an active staff member signed in with two-step verification.
export default async function AdminAppLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const config = supabaseConfig()!;
  return (
    <>
      <header style={{ borderBottom: "1px solid var(--rule)" }}>
        <div className="wrap" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", paddingTop: "16px", paddingBottom: "16px", flexWrap: "wrap" }}>
          <nav aria-label="Admin" style={{ display: "flex", alignItems: "center", gap: "8px 20px", flexWrap: "wrap" }}>
            <strong>Tanmaysaachi admin</strong>
            <Link href="/admin">Dashboard</Link>
            <Link href="/admin/schemes">Schemes</Link>
            <Link href="/admin/articles">Articles</Link>
            <Link href="/admin/media">Media</Link>
            <Link href="/admin/pages">Site pages</Link>
            <Link href="/admin/projects">Projects</Link>
            <Link href="/admin/pillars">Pillars</Link>
            <Link href="/admin/documents">Documents</Link>
            <Link href="/admin/claims">Unproven claims</Link>
            <Link href="/admin/enquiries">Enquiries</Link>
            <Link href="/admin/curated">Questions</Link>
            <Link href="/admin/organisation">Organisation</Link>
            <Link href="/admin/content">Org content</Link>
            <Link href="/admin/analytics">Analytics</Link>
            {/* Subscribers and donations are administrator-only (TDD §7.5); the database also refuses editors. */}
            {staff.role === "administrator" && <Link href="/admin/subscribers">Subscribers</Link>}
            {staff.role === "administrator" && <Link href="/admin/donations">Donations</Link>}
            {staff.role === "administrator" && <Link href="/admin/users">Users</Link>}
            {staff.role === "administrator" && <Link href="/admin/settings">Settings</Link>}
          </nav>
          <span className="small" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {staff.displayName} · {ROLE_LABEL[staff.role]}
            <SignOutButton config={config} />
          </span>
        </div>
      </header>
      <main className="wrap" style={{ paddingTop: "48px", paddingBottom: "48px" }}>
        {children}
      </main>
    </>
  );
}
