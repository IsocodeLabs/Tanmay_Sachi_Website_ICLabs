import { ENQUIRY_TYPES } from "./forms/enquiry.ts";
import { siteUrl } from "./seo.ts";

/*
 * Email templates: plain, accessible HTML with a text twin, built by one small
 * layout. Every string passed in is escaped, so visitor-supplied text (a name)
 * can never become markup. English only: Hindi copy arrives from the Foundation,
 * never by machine translation (Agreement cl. 3.2).
 */

export type MailBody = { subject: string; html: string; text: string };

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** A titled message of plain paragraphs and, optionally, one button link (http/https only). */
export function layout(subject: string, paragraphs: string[], action?: { label: string; url: string }): MailBody {
  const link = action && /^https?:\/\//.test(action.url) ? action : undefined;
  const html = [
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>`,
    `<body style="margin:0;padding:24px;background:#ffffff;color:#1a1a1a;font:16px/1.5 Arial,sans-serif">`,
    `<div style="max-width:560px;margin:0 auto">`,
    `<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(subject)}</h1>`,
    ...paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`),
    link
      ? `<p style="margin:0 0 16px"><a href="${escapeHtml(link.url)}" style="display:inline-block;padding:12px 20px;background:#5b2a86;color:#ffffff;text-decoration:underline">${escapeHtml(link.label)}</a></p>` +
        `<p style="margin:0 0 16px;font-size:14px">If the button does not work, copy this address into your browser: ${escapeHtml(link.url)}</p>`
      : "",
    `<p style="margin:24px 0 0;font-size:14px;color:#555555">Tanmaysaachi Mahila Empower Foundation</p>`,
    `</div></body></html>`,
  ].join("");
  const text = [subject, ...paragraphs, link ? `${link.label}: ${link.url}` : "", "Tanmaysaachi Mahila Empower Foundation"]
    .filter(Boolean)
    .join("\n\n");
  return { subject, html, text };
}

/** Double opt-in: the link carries the raw token whose hash newsletterRow stored. */
export const newsletterConfirmMail = (locale: string, token: string) =>
  layout(
    "Please confirm your subscription",
    [
      "You asked to receive news from the Tanmaysaachi Foundation. Confirm below and we will start sending it.",
      "If you did not ask for this, ignore this email and you will not hear from us. The link works for 7 days.",
    ],
    { label: "Confirm my subscription", url: `${siteUrl()}/${locale}/newsletter/confirm?token=${encodeURIComponent(token)}` },
  );

/**
 * Tells staff a new enquiry or callback request arrived: its type and a link, never the visitor's message or address.
 * shortcut: links to the list of new enquiries, because the public key cannot read back the new row's id; link the row once the insert can return it.
 */
export const enquiryNotifyMail = (enquiryType: string, callback = false) =>
  layout(
    callback ? "New callback request on the website" : "New enquiry on the website",
    [`Type: ${ENQUIRY_TYPES.find(([v]) => v === enquiryType)?.[1] ?? enquiryType}.`, callback ? "Open the admin for the number and the time they asked for." : "Open the admin to read it and reply within five working days."],
    { label: callback ? "Open new callbacks" : "Open new enquiries", url: `${siteUrl()}/admin/enquiries?status=new${callback ? "&kind=callback" : ""}` },
  );

/** Double opt-in for scheme alerts. `chosen` is what the link will switch on, so the reader can see it before pressing. */
export const alertConfirmMail = (locale: string, token: string, chosen: string) =>
  layout(
    "Please confirm your scheme alerts",
    [
      `You asked the Tanmaysaachi Foundation to email you when a government scheme opens, changes, nears its closing date or closes. You chose: ${chosen}.`,
      "If you did not ask for this, ignore this email and you will not hear from us. The link works for 7 days.",
    ],
    { label: "Confirm my alerts", url: `${siteUrl()}/${locale}/newsletter/confirm?list=alerts&token=${encodeURIComponent(token)}` },
  );

/** Someone signed up with an address that is already confirmed. Nothing changed; only the address's owner learns it. */
export const alreadySubscribedMail = (locale: string, stopToken: string | null) =>
  layout(
    "You are already subscribed",
    ["Someone, probably you, signed up with this address again. You were already subscribed and nothing has changed.", "To change what you receive, or to stop, use the link below."],
    stopToken ? { label: "Change or stop", url: `${siteUrl()}/${locale}/preferences?token=${stopToken}` } : undefined,
  );

/** Donation receipt (wired by the receipts module). */
export const donationReceiptMail = (name: string, receiptUrl: string) =>
  layout(
    "Your donation receipt",
    [`Dear ${name},`, "Thank you for your gift to the Tanmaysaachi Foundation. Your receipt is ready to download."],
    { label: "Download your receipt", url: receiptUrl },
  );

/** Form 10BE certificate for a financial year, e.g. "2026-27" (wired by the receipts module). */
export const certificate10BEMail = (name: string, financialYear: string, certificateUrl: string) =>
  layout(
    `Your Form 10BE certificate for ${financialYear}`,
    [
      `Dear ${name},`,
      `Your Form 10BE certificate for donations made in financial year ${financialYear} is ready. Keep it with your tax records.`,
    ],
    { label: "Download your certificate", url: certificateUrl },
  );
