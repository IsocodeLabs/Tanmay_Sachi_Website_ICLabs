// Constants the browser-side form components need. No Node imports here:
// guard.ts, donation.ts and feedback.ts use node:crypto and stay server-only.

/** A field people never see (spam check). */
export const HONEYPOT_FIELD = "website";

/**
 * PAN may be collected only once it can be encrypted with the Foundation's
 * Cloud KMS key (D8). Until then the field is not shown, and nothing reads a
 * submitted "pan" value. Turning this on also needs the encryption written.
 */
export const PAN_COLLECTION_ENABLED = false;

/** "Where should it go?", in the Approved Design's order, with the database value for each. */
export const DESIGNATIONS = [
  ["most_needed", "Where most needed"],
  ["womens_independence", "Women's independence"],
  ["learning", "Learning"],
  ["skills", "Skills"],
  ["specific_project", "A specific project"],
] as const;

/** "How often?", in the Approved Design's order. */
export const FREQUENCIES = [
  ["monthly", "Monthly"],
  ["once", "Once"],
] as const;

/** When someone would like to be called; messages Callback.times holds the labels. Same list as leads.callback_time (0029). */
export const CALLBACK_TIMES = ["any", "morning", "afternoon", "evening"] as const;

/** The three answers in the Approved Design's order. */
export const FEEDBACK_ANSWERS = [
  ["yes", "Yes"],
  ["partly", "Partly"],
  ["no", "No"],
] as const;
