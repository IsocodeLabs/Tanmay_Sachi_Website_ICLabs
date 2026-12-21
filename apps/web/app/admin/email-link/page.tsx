import type { Metadata } from "next";
import { EmailLinkForm } from "@/components/admin/password-forms";
import { supabaseConfig } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Choose a password" };

/** Where the links in Supabase's invitation and reset emails lead (docs/operations.md). */
export default function EmailLinkPage() {
  const config = supabaseConfig();
  return (
    <main className="wrap" style={{ paddingTop: "64px", paddingBottom: "64px" }}>
      <h1 className="h-xl">Choose a password</h1>
      <p className="lede" style={{ margin: "12px 0 32px" }}>
        You opened a link from an email. Select Continue to choose your password. The link works once.
      </p>
      {config ? <EmailLinkForm config={config} /> : <p className="small">Sign-in is not available in this environment.</p>}
    </main>
  );
}
