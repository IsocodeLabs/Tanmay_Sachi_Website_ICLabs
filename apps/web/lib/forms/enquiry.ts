import { z } from "zod";

/*
 * The Contact enquiry (TDD §10.2, leads table in supabase/migrations/0005).
 * One schema validates the form on the server before anything is written.
 */

/** The privacy notice shown under the Contact and callback forms (messages Contact.notice). Bump when that text changes; it is stored with every lead. */
export const CONTACT_CONSENT_NOTICE_VERSION = "contact-2026-10-23";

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

const optional = (max: number) =>
  z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const digits = (v: string) => v.replace(/\D/g, "").length;

/** 10 digits (an Indian mobile, or a landline with its STD code) to 15, the longest international number. */
export const phoneNumber = (problem: string) =>
  z
    .string()
    .max(40, problem)
    .regex(/^[+\d\s().-]+$/, problem)
    .refine((v) => digits(v) >= 10 && digits(v) <= 15, problem);

export const enquirySchema = z
  .object({
    enquiry_type: z.enum(ENQUIRY_TYPES.map(([value]) => value) as [string, ...string[]]),
    name: z.string().trim().min(1, "name").max(200, "name"),
    organisation: optional(200),
    email: optional(320).pipe(z.email("email").nullable()),
    phone: optional(40).pipe(phoneNumber("contact").nullable()),
    message: z.string().trim().min(1, "message").max(5000, "message"),
  })
  .refine((v) => v.email !== null || v.phone !== null, { message: "contact", path: ["email"] });

/** What the visitor typed, handed back so a failed send does not empty the form. */
export type EnquiryValues = Partial<Record<"enquiry_type" | "name" | "organisation" | "email" | "phone" | "message", string>>;

export type EnquiryState =
  | { status: "idle" }
  | { status: "sent" }
  | { status: "invalid"; fields: Array<"name" | "email" | "message" | "contact">; values: EnquiryValues }
  | { status: "limited"; values: EnquiryValues }
  | { status: "error"; values?: EnquiryValues };
