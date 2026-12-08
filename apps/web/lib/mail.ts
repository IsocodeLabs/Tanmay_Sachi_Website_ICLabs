/*
 * Outbound email (WP4). One function sends every mail through Postmark's HTTP
 * API. Without POSTMARK_SERVER_TOKEN and MAIL_FROM (or a recipient) nothing is
 * sent and nothing breaks. Logs carry codes only, never addresses (§12).
 * Server-side only.
 */

export type Mail = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };
export type SendResult = { skipped: true } | { sent: boolean };

// shortcut: Postmark only; if the Foundation picks SES (D7) replace the one fetch
export async function sendMail({ to, subject, html, text, headers = {} }: Mail): Promise<SendResult> {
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
        // Postmark wants marketing mail on its broadcast stream; everything else is transactional.
        MessageStream: headers["List-Unsubscribe"] ? "broadcast" : "outbound",
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { ErrorCode?: number };
      console.error("mail failed", res.status, body.ErrorCode ?? "");
    }
    return { sent: res.ok };
  } catch (e) {
    console.error("mail failed", e instanceof Error ? e.name : "error");
    return { sent: false };
  }
}
