import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/admin/password-forms";
import { adminDb } from "@/lib/supabase/admin";
import { supabaseConfig } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Choose a password" };

/** For any session, also before two-step sign-in: an invited person has no authenticator yet. It opens nothing else. */
export default async function PasswordPage() {
  const config = supabaseConfig();
  if (!config) redirect("/admin/sign-in");
  const db = await adminDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/admin/sign-in");
  const { data: factors } = await db.auth.mfa.listFactors();
  const factorId = factors?.totp.find((f) => f.status === "verified")?.id ?? null;
  return (
    <main className="wrap" style={{ paddingTop: "64px", paddingBottom: "64px" }}>
      <h1 className="h-xl">Choose a password</h1>
      <p className="lede" style={{ margin: "12px 0 32px" }}>
        {factorId
          ? "You need it each time you sign in, together with the code from your authenticator app."
          : "You need it each time you sign in. Next, you set up two-step sign-in with your phone."}
      </p>
      <PasswordForm config={config} email={data.user.email ?? ""} factorId={factorId} />
      <p className="small" style={{ marginTop: "24px" }}>
        <Link href="/admin">Leave without changing it</Link>
      </p>
    </main>
  );
}
