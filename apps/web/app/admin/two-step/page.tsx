import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TwoStepForm } from "@/components/admin/auth-forms";
import { adminDb } from "@/lib/supabase/admin";
import { supabaseConfig } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default async function TwoStepPage() {
  const config = supabaseConfig();
  if (!config) redirect("/admin/sign-in");
  const db = await adminDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/admin/sign-in");
  const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect("/admin");
  const { data: factors } = await db.auth.mfa.listFactors();
  const enrolled = factors?.totp.find((f) => f.status === "verified")?.id ?? null;
  return (
    <main className="wrap" style={{ paddingTop: "64px", paddingBottom: "64px" }}>
      <h1 className="h-xl">Two-step sign-in</h1>
      <p className="lede" style={{ margin: "12px 0 32px" }}>
        {enrolled ? "Enter the current code from your authenticator app." : "One more step before you can use the admin."}
      </p>
      <TwoStepForm config={config} factorId={enrolled} />
    </main>
  );
}
