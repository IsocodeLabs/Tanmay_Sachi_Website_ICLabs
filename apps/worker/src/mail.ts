/*
 * Outbound email from the worker: a small copy of apps/web/lib/mail.ts (the
 * worker cannot import the web app). Without POSTMARK_SERVER_TOKEN, MAIL_FROM
 * and a recipient it sends nothing. Logs carry codes only, never addresses.
 */

export type Mail = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

// shortcut: Postmark only; if the Foundation picks SES (D7) replace the one fetch
export async function sendMail({ to, subject, html, text, headers = {} }: Mail): Promise<{ skipped: true } | { sent: boolean }> {
  const token = process.env.POSTMARK_SERVER_TOKEN;
  const from = process.env.MAIL_FROM;
  if (!token || !from || !to) {
    console.info("mail skipped: not configured");
    return { skipped: true };
  }
  try {
    const res = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-Postmark-Server-Token": token },
      body: JSON.stringify({
        From: from,
        To: to,
        Subject: subject,
        HtmlBody: html,
        TextBody: text,
        Headers: Object.entries(headers).map(([Name, Value]) => ({ Name, Value })),
        MessageStream: "outbound",
      }),
    });
    if (!res.ok) console.error("mail failed", res.status);
    return { sent: res.ok };
  } catch (e) {
    console.error("mail failed", e instanceof Error ? e.name : "error");
    return { sent: false };
  }
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** Plain staff mail: a heading and escaped paragraphs, with a text twin. */
function layout(subject: string, paragraphs: string[]) {
  const html =
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>` +
    `<body style="margin:0;padding:24px;color:#1a1a1a;font:16px/1.5 Arial,sans-serif"><div style="max-width:560px;margin:0 auto">` +
    `<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(subject)}</h1>` +
    paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join("") +
    `</div></body></html>`;
  return { subject, html, text: [subject, ...paragraphs].join("\n\n") };
}

type RunResult = { status: string; detail: Record<string, unknown> };

/**
 * The scheme reviewer's mail after a run, or null when there is nothing to say:
 * a failed ingest run lists the failing sources; a staleness sweep lists the schemes reaching day 75.
 */
export function reviewerMail(job: "ingest" | "staleness", { status, detail }: RunResult) {
  if (job === "staleness") {
    const slugs = Array.isArray(detail.remind) ? (detail.remind as string[]) : [];
    if (status !== "succeeded" || !slugs.length) return null;
    return layout(`${slugs.length} scheme${slugs.length === 1 ? "" : "s"} due for re-verification`, [
      "These published schemes were verified 75 days ago. At 90 days the site marks them as possibly out of date.",
      ...slugs.map((s) => `- ${s}`),
      "Re-verify them in the admin under Schemes.",
    ]);
  }
  if (status !== "failed") return null;
  const failed = Object.entries(detail)
    .filter(([, v]) => (v as { status?: string } | null)?.status === "failed")
    .map(([key, v]) => `- ${key}: ${String((v as { error?: unknown }).error ?? "failed")}`);
  return layout("Scheme ingest run failed", [
    "The scheme ingest run failed. Public pages keep their last verified content.",
    ...(typeof detail.error === "string" ? [`Run error: ${detail.error}`] : []),
    ...failed,
    "See the source health in the admin, and the job_runs and source_runs tables.",
  ]);
}
