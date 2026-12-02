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
          <nav aria-label="Admin" style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            <strong>Tanmaysaachi admin</strong>
            <Link href="/admin">Dashboard</Link>
            <Link href="/admin/articles">Articles</Link>
            <Link href="/admin/pages">Site pages</Link>
            <Link href="/admin/projects">Projects</Link>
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
