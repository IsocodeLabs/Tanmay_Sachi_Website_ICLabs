import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Scheme review queue" };

const KIND = { new: "New scheme", changed: "Changed", disappeared: "Gone from source", conflict: "Sources disagree" } as const;

export default async function ReviewQueuePage({ searchParams }: { searchParams: Promise<{ approved?: string; dismissed?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const { data, error } = await (await adminDb())
    .from("change_signals")
    .select("id, kind, detail, detected_at, schemes(title)")
    .eq("status", "open")
    .order("detected_at");

  return (
    <>
      <h1 className="h-xl">Review queue</h1>
      <p className="small" style={{ margin: "8px 0 20px", maxWidth: "640px" }}>
        Differences found between a source and what the site shows. Nothing changes on the site until a person approves it. Oldest first.
      </p>
      {sp.approved && <p className="small" role="status">Approved and published.</p>}
      {sp.dismissed && <p className="small" role="status">Rejected; the reason is in the scheme&apos;s revisions.</p>}
      {error && <p role="alert" className="small">Could not load the queue.</p>}
      {data?.length === 0 && (
        <p className="lede">Nothing waiting. Changes will appear here once the scheme engine is checking sources.</p>
      )}
      {data && data.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {data.map((sig) => {
            const title = (sig.schemes as unknown as { title: string } | null)?.title ?? (sig.detail as { proposed?: { title?: string } })?.proposed?.title ?? "Untitled";
            return (
              <li key={sig.id} style={{ display: "flex", gap: "16px", flexWrap: "wrap", padding: "10px 0", borderBottom: "1px solid var(--rule)" }}>
                <Link href={`/admin/schemes/review/${sig.id}`} style={{ flex: "1 1 300px" }}>{title}</Link>
                <span className="small">{KIND[sig.kind as keyof typeof KIND]}</span>
                <span className="small">{new Date(sig.detected_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
