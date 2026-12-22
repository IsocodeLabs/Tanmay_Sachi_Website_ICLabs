import type { Field } from "@/components/admin/content-form";

/* What each feature switch does; the database `note` holds the reason for the last change. */
export const FLAG_LABEL: Record<string, string> = {
  outbound_alerts: "WhatsApp, SMS and email alerts to subscribers",
  live_ingestion: "Nightly ingestion from government scheme sources",
  rank_tracking: "Weekly lookup of keyword positions in Google, paid from the Foundation's DataForSEO account",
  search_indexing: "Not connected yet. Whether search engines may index the site is set on the server (ROBOTS_MODE)",
  retention_job: "Daily deletion of personal details whose time is over, as set under How long details are kept. What is deleted cannot be brought back",
};

/* Days before the data-keeping job deletes each kind; empty = kept. The names and the limits are the database's (0042). */
export const RETENTION_FIELDS: Field[] = [
  { name: "enquiries", label: "Other enquiries", hint: "Days after the enquiry was closed. One that is still open is kept." },
  { name: "callbacks", label: "Callback requests", hint: "Days after the request was closed. One that is still open is kept." },
  { name: "giving_details", label: "Give forms without a recorded gift", hint: "Days after the form was sent. Leave time to record gifts and issue receipts." },
  { name: "newsletter_signups", label: "Newsletter sign-ups never confirmed", hint: "Days after the last confirmation link ran out." },
  { name: "alert_signups", label: "Scheme alert sign-ups never confirmed", hint: "Days after the last confirmation link ran out." },
  { name: "article_feedback", label: "Answers to \"Was this useful?\"", hint: "Days after the answer. They hold no name. Analytics counts only what is kept." },
].map((f) => ({ ...f, inputMode: "numeric" }));

/* Integrations: presence of the configuration only, never its value (TDD App. C). */
export const INTEGRATIONS: Array<[name: string, vars: string[], purpose: string]> = [
  ["Visitor forms", ["FORM_SECRET"], "Contact, Give, newsletter and feedback forms can save"],
  ["Postmark", ["POSTMARK_SERVER_TOKEN", "MAIL_FROM"], "Receipts, newsletter confirmations and staff alerts by email"],
  ["Unsubscribe links", ["UNSUBSCRIBE_SECRET"], "Scheme alert sign-up, and the stop link in every newsletter and alert"],
  ["WhatsApp", ["WHATSAPP_PROVIDER_PHONE_NUMBER_ID", "WHATSAPP_PROVIDER_TOKEN"], "Scheme alerts on WhatsApp"],
  ["WhatsApp replies", ["WHATSAPP_WEBHOOK_VERIFY_TOKEN"], "Delivery reports and STOP replies from WhatsApp"],
  ["SMS", ["SMS_PROVIDER_URL", "SMS_PROVIDER_TOKEN", "SMS_PROVIDER_SENDER_ID", "SMS_PROVIDER_ENTITY_ID"], "Scheme alerts by SMS"],
  ["Razorpay", ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "NEXT_PUBLIC_RAZORPAY_KEY_ID"], "Online donations"],
  ["Google Analytics", ["GA4_PROPERTY_ID"], "Visitors and page views in Analytics"],
  ["Search Console", ["SEARCH_CONSOLE_SITE"], "Google Search figures in Analytics"],
  ["Vertex AI", ["VERTEX_PROJECT", "VERTEX_LOCATION", "VERTEX_MODEL"], "Drafting scheme summaries for review; alt text suggestions"],
];

export const isSet = (name: string) => Boolean(process.env[name]);
