import type { adminDb } from "@/lib/supabase/admin";

type Db = Awaited<ReturnType<typeof adminDb>>;

/* What each feature switch does; the database `note` holds the reason for the last change. */
export const FLAG_LABEL: Record<string, string> = {
  outbound_alerts: "WhatsApp, SMS and email alerts to subscribers",
  live_ingestion: "Nightly ingestion from government scheme sources",
  search_indexing: "Search engines may index the site",
  retention_job: "Deletes enquiries and donation intents after the Foundation's retention period",
};

/* The only site_settings keys the admin may write (task1 Stage 6.3: no free-form keys). */
export const SETTINGS = {
  featured_project: {
    label: "Featured project on the home page",
    hint: "The web address (slug) of a published project. Leave empty to show no featured project.",
    check: async (v: string, db: Db) => {
      const { data } = await db.from("projects").select("is_published").eq("slug", v).maybeSingle();
      return !data ? "No project has that web address." : !data.is_published ? "That project is not published yet." : null;
    },
  },
} satisfies Record<string, { label: string; hint: string; check: (v: string, db: Db) => Promise<string | null> }>;

export type SettingKey = keyof typeof SETTINGS;

/* Integrations: presence of the configuration only, never its value (TDD App. C). */
export const INTEGRATIONS: Array<[name: string, vars: string[], purpose: string]> = [
  ["Visitor forms", ["FORM_SECRET"], "Contact, Give, newsletter and feedback forms can save"],
  ["Postmark", ["POSTMARK_SERVER_TOKEN", "MAIL_FROM"], "Receipts, newsletter confirmations and staff alerts by email"],
  ["Unsubscribe links", ["UNSUBSCRIBE_SECRET"], "Scheme alert sign-up, and the stop link in every newsletter and alert"],
  ["WhatsApp", ["WHATSAPP_PROVIDER_PHONE_NUMBER_ID", "WHATSAPP_PROVIDER_TOKEN"], "Scheme alerts on WhatsApp"],
  ["SMS", ["SMS_PROVIDER_URL", "SMS_PROVIDER_TOKEN", "SMS_PROVIDER_SENDER_ID", "SMS_PROVIDER_ENTITY_ID"], "Scheme alerts by SMS"],
  ["Razorpay", ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "NEXT_PUBLIC_RAZORPAY_KEY_ID"], "Online donations"],
  ["Google Analytics", ["GA4_PROPERTY_ID"], "Visitors and page views in Analytics"],
  ["Search Console", ["SEARCH_CONSOLE_SITE"], "Google Search figures in Analytics"],
  ["Vertex AI", ["VERTEX_PROJECT", "VERTEX_LOCATION", "VERTEX_MODEL"], "Drafting scheme summaries for review; alt text suggestions"],
];

export const isSet = (name: string) => Boolean(process.env[name]);
