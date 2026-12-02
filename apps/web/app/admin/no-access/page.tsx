import type { Metadata } from "next";
import { SignOutButton } from "@/components/admin/auth-forms";
import { supabaseConfig } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  const config = supabaseConfig();
  return (
    <main className="wrap" style={{ paddingTop: "64px", paddingBottom: "64px" }}>
      <h1 className="h-xl">No access</h1>
      <p className="lede" style={{ margin: "12px 0 32px", maxWidth: "52ch" }}>
        You are signed in, but this account is not an active staff account, or does not have the role this page needs. Ask an administrator.
      </p>
      {config && <SignOutButton config={config} />}
    </main>
  );
}
