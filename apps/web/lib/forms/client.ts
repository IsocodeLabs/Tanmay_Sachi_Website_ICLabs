// Constants the browser-side form components need. No Node or zod imports here:
// guard.ts, donation.ts and feedback.ts use node:crypto, and zod adds 27 KB to a page.

/** A field people never see (spam check). */
export const HONEYPOT_FIELD = "website";
/** The least time a person takes to send a form; short, since the browser can fill in an email address at once. */
export const MIN_FILL_MS = 1500;

/**
 * PAN may be collected only once it can be encrypted with the Foundation's
 * Cloud KMS key (D8). Until then the field is not shown, and nothing reads a
 * submitted "pan" value. Turning this on also needs the encryption written.
 */
export const PAN_COLLECTION_ENABLED = false;

/** "I am getting in touch about", in the Approved Design's order, with the database value for each. */
export const ENQUIRY_TYPES = [
  ["csr_partnership", "A CSR partnership"],
  ["institutional_partnership", "A government or institutional partnership"],
  ["grant", "A grant or foundation enquiry"],
  ["volunteering", "Volunteering or contributing skills"],
  ["scheme_help", "Help with a scheme or application"],
  ["media", "Media"],
  ["other", "Something else"],
] as const;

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

/** States and union territories for scheme alerts, by the codes the scheme records use (apps/worker/src/normalise.ts). */
export const ALERT_STATES = [
  ["central", "Central schemes (all India)"],
  ["IN-AN", "Andaman and Nicobar Islands"], ["IN-AP", "Andhra Pradesh"], ["IN-AR", "Arunachal Pradesh"], ["IN-AS", "Assam"],
  ["IN-BR", "Bihar"], ["IN-CH", "Chandigarh"], ["IN-CG", "Chhattisgarh"], ["IN-DH", "Dadra and Nagar Haveli and Daman and Diu"],
  ["IN-DL", "Delhi"], ["IN-GA", "Goa"], ["IN-GJ", "Gujarat"], ["IN-HR", "Haryana"], ["IN-HP", "Himachal Pradesh"],
  ["IN-JK", "Jammu and Kashmir"], ["IN-JH", "Jharkhand"], ["IN-KA", "Karnataka"], ["IN-KL", "Kerala"], ["IN-LA", "Ladakh"],
  ["IN-LD", "Lakshadweep"], ["IN-MP", "Madhya Pradesh"], ["IN-MH", "Maharashtra"], ["IN-MN", "Manipur"], ["IN-ML", "Meghalaya"],
  ["IN-MZ", "Mizoram"], ["IN-NL", "Nagaland"], ["IN-OD", "Odisha"], ["IN-PY", "Puducherry"], ["IN-PB", "Punjab"],
  ["IN-RJ", "Rajasthan"], ["IN-SK", "Sikkim"], ["IN-TN", "Tamil Nadu"], ["IN-TS", "Telangana"], ["IN-TR", "Tripura"],
  ["IN-UP", "Uttar Pradesh"], ["IN-UK", "Uttarakhand"], ["IN-WB", "West Bengal"],
] as const;

/** "IN-HR" → "Haryana"; a code not in the list is shown as it is. */
export const stateName = (code: string): string => ALERT_STATES.find(([c]) => c === code)?.[1] ?? code;

/** The three answers in the Approved Design's order. */
export const FEEDBACK_ANSWERS = [
  ["yes", "Yes"],
  ["partly", "Partly"],
  ["no", "No"],
] as const;
