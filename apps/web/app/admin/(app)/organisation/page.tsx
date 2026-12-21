import type { Metadata } from "next";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ContentForm, type Field } from "@/components/admin/content-form";
import { Button } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { addContact, removeContact, saveOrganisation, type Contact } from "./actions";

export const metadata: Metadata = { title: "Organisation record" };

const TRANSLATED: Field[] = [
  { name: "legal_name", label: "Legal name", required: true },
  { name: "registered_address", label: "Registered address", type: "textarea", rows: 3 },
  { name: "track_record", label: "Track record", hint: "For example: year 1 of 3." },
];

type Bilingual = { en?: string; hi?: string } | null;

export default async function OrganisationPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const staff = await requireStaff();
  const { saved, error } = await searchParams;
  const db = await adminDb();
  const [{ data: o }, { data: team }, { data: media }] = await Promise.all([
    db.from("organisation_record").select("*").maybeSingle(),
    db.from("team_members").select("id, name").order("position"),
    db.from("media").select("id, alt_text").order("created_at", { ascending: false }).limit(200),
  ]);
  const fields: Field[] = [
    { name: "legal_form", label: "Legal form", hint: "For example: Section 8 company." },
    {
      name: "grievance_officer_id",
      label: "Grievance officer",
      type: "select",
      options: [["", "Not named yet"], ...(team ?? []).map((t) => [t.id, t.name] as const)],
      hint: "Chosen from the team. Required before launch (IT Rules 2021).",
    },
    { name: "states_of_operation", label: "States of operation", hint: "Separate states with commas." },
    // 80G receipt settings (0023). Printed on every receipt and on Form 10BE.
    { name: "reg_80g_number", label: "80G registration number (URN)" },
    { name: "reg_80g_valid_from", label: "80G valid from", hint: "YYYY-MM-DD. Also used as the URN issue date in Form 10BD." },
    { name: "reg_80g_valid_to", label: "80G valid to", hint: "YYYY-MM-DD." },
    { name: "reg_12a_number", label: "12A / 12AB registration number" },
    { name: "trust_pan", label: "Foundation PAN", hint: "The Foundation's own PAN, printed on receipts." },
    { name: "signatory_name", label: "Receipt signatory" },
    { name: "signatory_designation", label: "Signatory designation" },
    {
      name: "signature_media_id",
      label: "Signature image",
      type: "select",
      options: [["", "None"], ...(media ?? []).map((m) => [m.id, (m.alt_text as Bilingual)?.en ?? m.id] as const)],
      hint: "Upload it in Media and record the signatory's consent there first. Printed on the admin copy of new receipts while that consent is on file.",
    },
    { name: "receipt_prefix", label: "Receipt number prefix", hint: "Capital letters and digits, e.g. TMEF. Applies to new receipts." },
  ];
  const contacts = ((o?.contacts as Contact[]) ?? []);
  const isAdmin = staff.role === "administrator";
  const initial: Record<string, string> = {
    legal_form: o?.legal_form ?? "",
    grievance_officer_id: o?.grievance_officer_id ?? "",
    states_of_operation: ((o?.states_of_operation as string[] | null) ?? []).join(", "),
    ...Object.fromEntries(
      ["reg_80g_number", "reg_80g_valid_from", "reg_80g_valid_to", "reg_12a_number", "trust_pan", "signatory_name", "signatory_designation", "signature_media_id"].map(
        (k) => [k, (o?.[k] as string | null) ?? ""],
      ),
    ),
    receipt_prefix: o?.receipt_prefix ?? "TMEF",
  };
  for (const l of ["en", "hi"] as const) {
    initial[`${l}_legal_name`] = (o?.legal_name as Bilingual)?.[l] ?? "";
    initial[`${l}_registered_address`] = (o?.registered_address as Bilingual)?.[l] ?? "";
    initial[`${l}_track_record`] = (o?.track_record as Bilingual)?.[l] ?? "";
  }

  return (
    <>
      <h1 className="h-xl">Organisation record</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        The Foundation&apos;s legal identity and contact points. {isAdmin ? "" : "Only an administrator can change these."}
      </p>
      {saved && <p className="small" role="status">Saved.</p>}
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}

      {isAdmin ? (
        <ContentForm action={saveOrganisation} initial={initial} fields={fields} translated={TRANSLATED} submitLabel="Save" />
      ) : (
        <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 16px" }}>
          <dt className="small">Legal name</dt><dd>{initial.en_legal_name || "—"}</dd>
          <dt className="small">Legal form</dt><dd>{initial.legal_form || "—"}</dd>
          <dt className="small">Grievance officer</dt><dd>{team?.find((t) => t.id === initial.grievance_officer_id)?.name ?? "—"}</dd>
          <dt className="small">Registered address</dt><dd style={{ whiteSpace: "pre-wrap" }}>{initial.en_registered_address || "—"}</dd>
          <dt className="small">Track record</dt><dd>{initial.en_track_record || "—"}</dd>
          <dt className="small">States of operation</dt><dd>{initial.states_of_operation || "—"}</dd>
          <dt className="small">80G registration</dt><dd>{initial.reg_80g_number || "—"}</dd>
          <dt className="small">12A / 12AB registration</dt><dd>{initial.reg_12a_number || "—"}</dd>
        </dl>
      )}

      <section aria-labelledby="contacts" style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" }}>
        <h2 id="contacts" className="h-sm">Contact points</h2>
        {contacts.length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>None yet. The Contact page keeps its placeholders until these are filled.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, marginTop: "12px" }}>
            {contacts.map((c, i) => (
              <li key={i} style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid var(--rule)" }}>
                <span>
                  <strong>{c.role}</strong> · {c.name}{c.designation && `, ${c.designation}`} {c.email && <span className="small">· {c.email}</span>} {c.phone && <span className="small">· {c.phone}</span>}
                </span>
                {isAdmin && (
                  <ConfirmDelete action={removeContact.bind(null, i)} item={`${c.role} ${c.name}`} label="Remove" />
                )}
              </li>
            ))}
          </ul>
        )}
        {isAdmin && (
          <form action={addContact} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", marginTop: "16px" }}>
            {[
              ["role", "Role (e.g. Partnerships, Grievance officer)"],
              ["name", "Name"],
              ["designation", "Designation"],
              ["email", "Email"],
              ["phone", "Phone"],
            ].map(([n, label]) => (
              <div key={n} className="field" style={{ flex: "1 1 180px", marginBottom: 0 }}>
                <label htmlFor={`c-${n}`}>{label}</label>
                <input id={`c-${n}`} name={n} type={n === "email" ? "email" : "text"} required={n === "role"} />
              </div>
            ))}
            <Button type="submit" sm>Add contact</Button>
          </form>
        )}
      </section>
    </>
  );
}
