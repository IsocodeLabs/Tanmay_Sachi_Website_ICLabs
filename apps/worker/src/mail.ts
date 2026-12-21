/*
 * Outbound email from the worker: a small copy of apps/web/lib/mail.ts (the
 * worker cannot import the web app). Without POSTMARK_SERVER_TOKEN, MAIL_FROM
 * and a recipient it sends nothing. Logs carry codes only, never addresses.
 */

import { post, type Delivery } from "./messaging.ts";

export type Mail = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

// shortcut: Postmark only; if the Foundation picks SES (D7) replace the one fetch
export async function sendMail({ to, subject, html, text, headers = {} }: Mail): Promise<Delivery> {
  const token = process.env.POSTMARK_SERVER_TOKEN;
  const from = process.env.MAIL_FROM;
  if (!token || !from || !to) {
    console.info("mail skipped: not configured");
    return { skipped: true };
  }
  const result = await post(
    "https://api.postmarkapp.com/email",
    { "X-Postmark-Server-Token": token },
    {
      From: from,
      To: to,
      Subject: subject,
      HtmlBody: html,
      TextBody: text,
      Headers: Object.entries(headers).map(([Name, Value]) => ({ Name, Value })),
      // As in the web app: mail people can unsubscribe from goes on the broadcast stream.
      MessageStream: headers["List-Unsubscribe"] ? "broadcast" : "outbound",
    },
    (a) => a.MessageID,
  );
  if ("error" in result) console.error("mail failed", result.error);
  return result;
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** Plain mail: a heading, escaped paragraphs and links, with a text twin. Links are ours, always http(s). */
export function layout(subject: string, paragraphs: string[], links: Array<{ label: string; url: string }> = []) {
  const html =
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>` +
    `<body style="margin:0;padding:24px;color:#1a1a1a;font:16px/1.5 Arial,sans-serif"><div style="max-width:560px;margin:0 auto">` +
    `<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(subject)}</h1>` +
    paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join("") +
    links.map((l) => `<p style="margin:0 0 16px"><a href="${escapeHtml(l.url)}" style="color:#5b2a86">${escapeHtml(l.label)}</a></p>`).join("") +
    `</div></body></html>`;
  return { subject, html, text: [subject, ...paragraphs, ...links.map((l) => `${l.label}: ${l.url}`)].join("\n\n") };
}

type RunResult = { status: string; detail: Record<string, unknown> };

/**
 * The scheme reviewer's mail after a run, or null when there is nothing to say:
 * a source that stopped working or works again, or a failed alerts run; a staleness sweep lists the schemes reaching day 75;
 * the refund check lists the missed refunds it recorded, and says why when it failed.
 */
export function reviewerMail(job: "ingest" | "staleness" | "alerts" | "refunds", { status, detail }: RunResult) {
  if (job === "refunds") {
    const recorded = (detail.recorded ?? []) as Array<{ refund: string; payment: string }>;
    if (status !== "failed" && !recorded.length) return null;
    const subject = status === "failed" ? "Razorpay refund check failed" : `${recorded.length} missed Razorpay refund${recorded.length === 1 ? "" : "s"} recorded`;
    return layout(subject, [
      ...(status === "failed" ? [`The daily check for refunds the website missed stopped: ${String(detail.error)}. The next run checks again.`] : []),
      ...(recorded.length
        ? [
            "Razorpay made these refunds, but its notice never reached the website. They are recorded now, and the raised figures are lower.",
            ...recorded.map((r) => `- ${r.refund} (payment ${r.payment})`),
            "A receipt already sent for one of these gifts still shows the amount before the refund. See Receipts in the admin manual.",
          ]
        : []),
    ]);
  }
  if (job === "staleness") {
    const slugs = Array.isArray(detail.remind) ? (detail.remind as string[]) : [];
    if (status !== "succeeded" || !slugs.length) return null;
    return layout(`${slugs.length} scheme${slugs.length === 1 ? "" : "s"} due for re-verification`, [
      "These published schemes were verified 75 days ago. At 90 days the site marks them as possibly out of date.",
      ...slugs.map((s) => `- ${s}`),
      "Re-verify them in the admin under Schemes.",
    ]);
  }
  if (job === "alerts") {
    if (status !== "failed") return null;
    return layout("Scheme alerts run failed", [
      "The scheme alerts run failed. Alerts still waiting are tried again on the next run.",
      String(detail.error ?? "No message was accepted. See the outbox table for the reason."),
    ]);
  }
  // Once down, once back: compared with each source's previous run, so a source that keeps failing sends nothing.
  const sources = Object.entries(detail) as [string, { status?: string; error?: unknown; previous?: string | null } | null][];
  const down = sources.filter(([, v]) => v?.status === "failed" && v.previous !== "failed");
  const back = sources.filter(([, v]) => v?.status === "succeeded" && v.previous === "failed");
  // The same for an error that stopped the whole run. Its text is not compared: gateway errors can differ every time.
  const runError = typeof detail.error === "string" ? detail.error : null;
  const lastError = typeof detail.previous_error === "string" ? detail.previous_error : null;
  const runDown = runError !== null && lastError === null;
  const runBack = runError === null && lastError !== null && status !== "skipped";
  if (!down.length && !back.length && !runDown && !runBack) return null;
  const count = (n: number) => `${n} scheme source${n === 1 ? "" : "s"}`;
  const subject = down.length && back.length
    ? `${count(down.length)} stopped working, ${back.length} working again`
    : down.length
    ? `${count(down.length)} stopped working`
    : back.length
    ? `${count(back.length)} working again`
    : runDown
    ? "Scheme ingest run failed"
    : "Scheme ingest run working again";
  return layout(subject, [
    ...(down.length
      ? ["Stopped working. Public pages keep their last verified content. No more email about these until they work again.", ...down.map(([key, v]) => `- ${key}: ${String(v?.error ?? "failed")}`)]
      : []),
    ...(back.length ? ["Working again:", ...back.map(([key]) => `- ${key}`)] : []),
    ...(runDown ? [`The ingest run failed as a whole: ${runError}`] : []),
    ...(runBack ? [`The ingest run works again. It had failed as a whole: ${lastError}`] : []),
    "See the source health in the admin, and the job_runs and source_runs tables.",
  ]);
}
