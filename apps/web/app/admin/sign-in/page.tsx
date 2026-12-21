import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/admin/auth-forms";
import { adminDb } from "@/lib/supabase/admin";
import { supabaseConfig } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  const config = supabaseConfig();
  if (config) {
    const { data } = await (await adminDb()).auth.getUser();
    if (data.user) redirect("/admin/two-step");
  }
  return (
    <main className="wrap" style={{ paddingTop: "64px", paddingBottom: "64px" }}>
      <h1 className="h-xl">Staff sign-in</h1>
      <p className="lede" style={{ margin: "12px 0 32px" }}>
        For Tanmaysaachi staff. Accounts are created by an administrator.
      </p>
      {config ? <SignInForm config={config} /> : <p className="small">Sign-in is not available in this environment.</p>}
      <p className="small" style={{ marginTop: "24px" }}>
        <Link href="/admin/forgot-password">Forgotten your password?</Link>
      </p>
    </main>
  );
}
