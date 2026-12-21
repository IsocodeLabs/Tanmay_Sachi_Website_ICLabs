import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/admin/password-forms";

export const metadata: Metadata = { title: "Forgotten password" };

export default function ForgotPasswordPage() {
  return (
    <main className="wrap" style={{ paddingTop: "64px", paddingBottom: "64px" }}>
      <h1 className="h-xl">Forgotten password</h1>
      <p className="lede" style={{ margin: "12px 0 32px" }}>
        Enter the email you sign in with. We send a link to choose a new password.
      </p>
      <ForgotPasswordForm />
      <p className="small" style={{ marginTop: "24px" }}>
        <Link href="/admin/sign-in">Back to sign-in</Link>
      </p>
    </main>
  );
}
