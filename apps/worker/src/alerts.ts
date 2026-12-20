import { createHash, createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { layout, sendMail, type Mail } from "./mail.ts";
import { sendPhone, type Delivery, type PhoneChannel, type Template } from "./messaging.ts";

/*
 * Scheme alerts (WP17, migration 0028). The database turns waiting events into
 * outbox rows (queue_alerts) and hands them out a few at a time (claim_alerts);
 * this sends them and records what the provider said.
 *
 * At most once: a row is marked 'sending' before the provider is called. If the
 * run dies, or the provider never answers, nobody can tell whether the message
 * left, so it is written off rather than sent again. The cost is that a crash can
 * lose up to BATCH messages. Only a clear refusal goes back for another run, up
 * to MAX_ATTEMPTS.
 */

const BATCH = 10;
const MAX_ATTEMPTS = 3;
const MAX_WAIT_MS = 7 * 86_400_000; // as queue_alerts does for events: old news is not sent

export type Claim = {
  id: string;
  channel: "email" | PhoneChannel;
  address: string;
  locale: "en" | "hi";
  unsubscribe_token_hash: string;
  attempts: number;
  kind: "scheme_opened" | "scheme_changed" | "scheme_closing" | "scheme_shut";
  title: string;
  slug: string;
  closes_on: string | null;
};
type StoredTemplate = Template & { key: string; channel: string };

type Result = { data: unknown; error: { message: string } | null };
function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/** The same token as apps/web/lib/forms/newsletter.ts makes for an address; both tests hold the same example. */
export const unsubscribeToken = (address: string, secret: string) => createHmac("sha256", secret).update(address.trim().toLowerCase()).digest("base64url");

const day = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)) : "";

// content-gap: alert wording, for the Foundation to approve. English only until it supplies the Hindi.
const WORDS: Record<Claim["kind"], (c: Claim) => [subject: string, sentence: string]> = {
  scheme_opened: (c) => [`Now open: ${c.title}`, `${c.title} is listed as open.${c.closes_on ? ` Closing date: ${day(c.closes_on)}.` : ""}`],
  scheme_changed: (c) => [`Details changed: ${c.title}`, `The details of ${c.title} have changed. Read the updated entry before you act on the old one.`],
  scheme_closing: (c) => [`Closing on ${day(c.closes_on)}: ${c.title}`, `The closing date we have for ${c.title} is ${day(c.closes_on)}.`],
  scheme_shut: (c) => [`Closed: ${c.title}`, `${c.title} is now listed as closed.`],
};

/** The email for one claim, with the RFC 8058 one-click headers and the links to change or stop. */
export function alertMail(c: Claim, site: string, token: string): Mail {
  const [subject, sentence] = WORDS[c.kind](c);
  return {
    to: c.address,
    ...layout(
      subject,
      [
        sentence,
        "Check the official page before you act. Tanmaysaachi is not affiliated with or endorsed by any government body.",
        "You get this because you asked the Tanmaysaachi Foundation for scheme alerts.",
      ],
      [
        { label: "Read about this scheme", url: `${site}/${c.locale}/schemes/${c.slug}` },
        { label: "Change what you hear about", url: `${site}/${c.locale}/preferences?token=${token}` },
        { label: "Stop these alerts", url: `${site}/${c.locale}/unsubscribe?list=alerts&token=${token}` },
      ],
    ),
    headers: {
      "List-Unsubscribe": `<${site}/api/unsubscribe?list=alerts&token=${token}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

async function deliver(c: Claim, site: string, secret: string, templates: StoredTemplate[]): Promise<Delivery> {
  const token = unsubscribeToken(c.address, secret);
  // A different secret here than on the website would send links that stop nothing.
  if (createHash("sha256").update(token).digest("hex") !== c.unsubscribe_token_hash) {
    return { sent: false, retry: true, error: "UNSUBSCRIBE_SECRET differs from the website's" };
  }
  if (c.channel === "email") return sendMail(alertMail(c, site, token));
  const usable = templates.filter((t) => t.key === c.kind && t.channel === c.channel);
  const template = usable.find((t) => t.language === c.locale) ?? usable.find((t) => t.language === "en");
  if (!template) return { skipped: true };
  return sendPhone(c.channel, c.address, template, {
    title: c.title,
    link: `${site}/${c.locale}/schemes/${c.slug}`,
    closes_on: day(c.closes_on),
    stop_link: `${site}/${c.locale}/unsubscribe?list=alerts&token=${token}`,
  });
}

/** What the outbox row becomes. Error text is a code, never an address. */
export function outcome(d: Delivery, attempts: number) {
  if ("skipped" in d) return { status: "skipped", last_error: "channel not configured" };
  if (d.sent) return { status: "accepted", provider_message_id: d.id, accepted_at: new Date().toISOString(), last_error: null };
  return { status: d.retry && attempts < MAX_ATTEMPTS ? "pending" : "failed", last_error: d.error };
}

/** One run: match waiting events, then send until nothing is left to claim. */
// shortcut: BATCH at a time, so a few messages a second; raise BATCH if a run ever nears the job's time limit.
export async function runAlerts(db: SupabaseClient) {
  const job = must<{ id: string }>(await db.from("job_runs").insert({ job: "alerts" }).select("id").single());
  const counts: Record<string, number> = { accepted: 0, pending: 0, failed: 0, skipped: 0 };
  const detail: Record<string, unknown> = { counts };
  let status: "succeeded" | "failed" | "skipped" = "succeeded";
  try {
    const flag = must<{ enabled: boolean } | null>(await db.from("feature_flags").select("enabled").eq("key", "outbound_alerts").maybeSingle());
    if (!flag?.enabled) {
      status = "skipped";
      detail.reason = "outbound_alerts feature flag is off";
    } else {
      // Checked before anything is matched, so a missing variable loses no alert.
      const { SITE_URL: siteUrl = "", UNSUBSCRIBE_SECRET: secret = "" } = process.env;
      const missing = ["SITE_URL", "UNSUBSCRIBE_SECRET", "POSTMARK_SERVER_TOKEN", "MAIL_FROM"].filter((name) => !process.env[name]);
      if (missing.length) throw new Error(`Set ${missing.join(", ")} to send alerts.`);
      if (!/^https?:\/\//.test(siteUrl) || !URL.canParse(siteUrl)) throw new Error("SITE_URL must be a full address, starting with https://");
      const site = new URL(siteUrl).origin;
      detail.queued = must<number>(await db.rpc("queue_alerts"));
      must(await db.from("outbox").update({ status: "skipped", last_error: "waited more than 7 days" }).eq("status", "pending").lt("created_at", new Date(Date.now() - MAX_WAIT_MS).toISOString()));
      const templates = must<StoredTemplate[]>(await db.from("message_templates").select("key, channel, language, provider_ref, body").eq("status", "approved"));
      for (;;) {
        const claims = must<Claim[]>(await db.rpc("claim_alerts", { p_limit: BATCH }));
        if (!claims.length) break;
        // Let every send in the batch be recorded before a failed write stops the run.
        const done = await Promise.allSettled(
          claims.map(async (c) => {
            const next = outcome(await deliver(c, site, secret, templates), c.attempts);
            counts[next.status] = (counts[next.status] ?? 0) + 1;
            must(await db.from("outbox").update(next).eq("id", c.id).eq("status", "sending"));
            return next.status;
          }),
        );
        for (const d of done) if (d.status === "rejected") throw d.reason;
        // A full batch without one success is the provider, not the addresses. Going on would use up every alert's tries.
        if (claims.length === BATCH && done.every((d) => d.status === "fulfilled" && ["pending", "failed"].includes(d.value))) {
          throw new Error(`The provider took none of ${BATCH} messages, so the run stopped. The rest wait for the next run; the outbox table has the reason.`);
        }
      }
      if (!counts.accepted && (counts.pending || counts.failed)) status = "failed"; // nothing got through: tell someone
    }
  } catch (e) {
    status = "failed";
    detail.error = e instanceof Error ? e.message : String(e);
  }
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}
