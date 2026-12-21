import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { PublishControls } from "@/components/admin/publish-controls";
import { Button } from "@/components/ui/primitives";
import { formatPaise } from "@/lib/format/money";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import {
  addCostLine,
  addObjective,
  addObjectiveAddition,
  addTier,
  adjustTier,
  clearTierAdjustment,
  deleteCostLine,
  deleteObjective,
  deleteTier,
  saveProject,
  setProjectPublished,
} from "../actions";
import { PROJECT_TRANSLATED, projectFields } from "../fields";
import { pillarOptions } from "../pillars";

export const metadata: Metadata = { title: "Edit project" };

type Bilingual = { en?: string; hi?: string } | null;
type Translation = { locale: string; title: string; summary: string | null; body: { text?: string } | null; unknowns: { text?: string } | null; status: string };
type CostLine = { id: string; label: Bilingual; unit_cost_paise: number; quantity: number };
type Tier = { id: string; cost_line_id: string; units: number; amount_override_paise: number | null; override_reason: string | null; overridden_at: string | null };
type Objective = { id: string; body: Bilingual; locked_at: string | null };
type Addition = { id: string; body: Bilingual; added_at: string };

const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const section = { borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" } as const;
const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;

export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const { saved, error } = await searchParams;
  const db = await adminDb();
  const { data: p } = await db
    .from("projects")
    .select("*, project_translations(locale, title, summary, body, unknowns, status)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const [lines, tiers, objectives, additions, pillars, raised] = await Promise.all([
    db.from("project_cost_lines").select("id, label, unit_cost_paise, quantity").eq("project_id", id).order("position").order("created_at"),
    db.from("giving_tiers").select("id, cost_line_id, units, amount_override_paise, override_reason, overridden_at").eq("project_id", id).order("created_at"),
    db.from("project_objectives").select("id, body, locked_at").eq("project_id", id).order("position").order("created_at"),
    db.from("project_objective_additions").select("id, body, added_at").eq("project_id", id).order("added_at"),
    pillarOptions(db),
    staff.role === "administrator" ? db.rpc("project_raised_paise", { p_project: id }) : Promise.resolve({ data: null }),
  ]);
  const costLines = (lines.data ?? []) as CostLine[];
  const lineById = new Map(costLines.map((l) => [l.id, l]));
  // Closed for good by the first publication (commitment 2, 0036), also while the project is withdrawn.
  const closed = p.is_published || Boolean(p.published_at) || ((objectives.data ?? []) as Objective[]).some((o) => o.locked_at);

  // Separate read: before migration 0045 there is no plan column, and the field starts empty.
  const { data: plans } = await db.from("project_translations").select("locale, plan").eq("project_id", id).returns<{ locale: string; plan: { text?: string } | null }[]>();

  const tr = (locale: string) => (p.project_translations as Translation[]).find((t) => t.locale === locale);
  const initial: Record<string, string> = {
    slug: p.slug,
    pillar_id: p.pillar_id ?? "",
    status: p.status,
    progress_percent: p.progress_percent == null ? "" : String(p.progress_percent),
    location: p.location?.text ?? "",
    is_featured: p.is_featured ? "on" : "",
    state: p.state ?? "",
    district: p.district ?? "",
    participants: p.participants == null ? "" : String(p.participants),
    start_date: p.start_date ?? "",
    delivery_partner: p.delivery_partner ?? "",
    show_raised: p.show_raised ? "on" : "",
  };
  for (const l of ["en", "hi"] as const) {
    const t = tr(l);
    initial[`${l}_title`] = t?.title ?? "";
    initial[`${l}_summary`] = t?.summary ?? "";
    initial[`${l}_body`] = t?.body?.text ?? "";
    initial[`${l}_plan`] = plans?.find((x) => x.locale === l)?.plan?.text ?? "";
    initial[`${l}_unknowns`] = t?.unknowns?.text ?? "";
    for (const f of ["outcomes", "utilisation", "shortfall_note", "community"]) initial[`${l}_${f}`] = (p[f] as Bilingual)?.[l] ?? "";
    initial[`${l}_measures`] = ((p.measures ?? []) as Bilingual[]).map((m) => m?.[l] ?? "").join("\n");
  }

  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>{initial.en_title}</h1>
      {saved && <p className="small" role="status" style={{ marginBottom: "16px" }}>Saved.</p>}
      {error && (
        <p className="small" role="alert" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {error}
        </p>
      )}
      <PublishControls
        items={(["en", "hi"] as const).map((locale) => ({
          locale,
          label: locale === "en" ? "English" : "Hindi",
          exists: Boolean(tr(locale)),
          published: locale === "en" ? p.is_published && tr("en")?.status === "published" : tr("hi")?.status === "published",
          blockedReason: locale === "hi" && !p.is_published ? "Publish English first." : undefined,
        }))}
        action={setProjectPublished.bind(null, p.id)}
      />
      {closed && (
        <p className="small" style={{ marginBottom: "24px" }}>
          {p.is_published ? "Published." : "Withdrawn after being published."} Its objectives are locked; changes are recorded below as dated additions.
        </p>
      )}

      <ContentForm action={saveProject.bind(null, p.id)} initial={initial} fields={projectFields(pillars)} translated={PROJECT_TRANSLATED} />

      <section aria-labelledby="budget" style={section}>
        <h2 id="budget" className="h-sm">Budget (cost lines)</h2>
        <p className="small" style={{ margin: "6px 0 16px" }}>Giving tiers are generated from these lines; they cannot be typed by hand.</p>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Line</th>
              <th scope="col" style={cell}>Per unit</th>
              <th scope="col" style={cell}>Quantity</th>
              <th scope="col" style={cell}>Total</th>
              <th scope="col" style={cell}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {costLines.map((l) => (
              <tr key={l.id}>
                <td style={cell}>{l.label?.en}</td>
                <td style={cell}>{formatPaise(l.unit_cost_paise)}</td>
                <td style={cell}>{l.quantity}</td>
                <td style={cell}>{formatPaise(l.unit_cost_paise * l.quantity)}</td>
                <td style={cell}>
                  <form action={deleteCostLine.bind(null, p.id, l.id)}>
                    <Button type="submit" ghost sm>Remove</Button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={addCostLine.bind(null, p.id)} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", marginTop: "16px" }}>
          <div className="field" style={{ flex: "2 1 220px", marginBottom: 0 }}>
            <label htmlFor="cl-label">Line</label>
            <input id="cl-label" name="label" required />
          </div>
          <div className="field" style={{ flex: "1 1 140px", marginBottom: 0 }}>
            <label htmlFor="cl-cost">Cost per unit (₹)</label>
            <input id="cl-cost" name="unit_cost" inputMode="decimal" required />
          </div>
          <div className="field" style={{ flex: "0 1 100px", marginBottom: 0 }}>
            <label htmlFor="cl-qty">Quantity</label>
            <input id="cl-qty" name="quantity" inputMode="numeric" defaultValue="1" />
          </div>
          <Button type="submit" sm>Add line</Button>
        </form>
      </section>

      <section aria-labelledby="tiers" style={section}>
        <h2 id="tiers" className="h-sm">Giving tiers</h2>
        <p className="small" style={{ margin: "6px 0 16px" }}>
          Each tier is units of one cost line. Only an administrator can adjust an amount, with a reason; it then shows publicly as adjusted.
        </p>
        <ul style={{ listStyle: "none", padding: 0 }}>
          {((tiers.data ?? []) as Tier[]).map((t) => {
            const line = lineById.get(t.cost_line_id);
            const derived = (line?.unit_cost_paise ?? 0) * t.units;
            return (
              <li key={t.id} style={{ ...cell, display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "center" }}>
                <span>
                  <strong>{formatPaise(t.amount_override_paise ?? derived)}</strong> · {t.units} × {line?.label?.en}
                  {t.amount_override_paise != null && (
                    <span className="small">
                      {" "}
                      — adjusted from {formatPaise(derived)} on {t.overridden_at && date(t.overridden_at)}: {t.override_reason}
                    </span>
                  )}
                </span>
                <form action={deleteTier.bind(null, p.id, t.id)}>
                  <Button type="submit" ghost sm>Remove</Button>
                </form>
                {staff.role === "administrator" &&
                  (t.amount_override_paise != null ? (
                    <form action={clearTierAdjustment.bind(null, p.id, t.id)}>
                      <Button type="submit" ghost sm>Clear adjustment</Button>
                    </form>
                  ) : (
                    <form action={adjustTier.bind(null, p.id, t.id)} style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                      <label className="small" htmlFor={`adj-${t.id}`}>Adjust to ₹</label>
                      <input id={`adj-${t.id}`} name="amount" inputMode="decimal" required style={{ width: "110px" }} />
                      <label className="small" htmlFor={`why-${t.id}`}>Reason</label>
                      <input id={`why-${t.id}`} name="reason" required style={{ width: "220px" }} />
                      <Button type="submit" ghost sm>Adjust</Button>
                    </form>
                  ))}
              </li>
            );
          })}
        </ul>
        {costLines.length > 0 ? (
          <form action={addTier.bind(null, p.id)} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", marginTop: "16px" }}>
            <div className="field" style={{ flex: "2 1 220px", marginBottom: 0 }}>
              <label htmlFor="tier-line">Cost line</label>
              <select id="tier-line" name="cost_line_id">
                {costLines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label?.en} ({formatPaise(l.unit_cost_paise)} each)
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ flex: "0 1 100px", marginBottom: 0 }}>
              <label htmlFor="tier-units">Units</label>
              <input id="tier-units" name="units" inputMode="numeric" defaultValue="1" />
            </div>
            <Button type="submit" sm>Add tier</Button>
          </form>
        ) : (
          <p className="small">Add a cost line first.</p>
        )}
      </section>

      <section aria-labelledby="objectives" style={section}>
        <h2 id="objectives" className="h-sm">Objectives</h2>
        <ol style={{ paddingLeft: "20px", margin: "12px 0" }}>
          {((objectives.data ?? []) as Objective[]).map((o) => (
            <li key={o.id} style={{ marginBottom: "8px" }}>
              {o.body?.en}{" "}
              {o.locked_at ? (
                <span className="small">(locked {date(o.locked_at)})</span>
              ) : (
                <form action={deleteObjective.bind(null, p.id, o.id)} style={{ display: "inline" }}>
                  <Button type="submit" ghost sm>Remove</Button>
                </form>
              )}
            </li>
          ))}
        </ol>
        {closed ? (
          <>
            <h3 className="small" style={{ fontWeight: 600, marginTop: "20px" }}>Dated additions</h3>
            <ul style={{ paddingLeft: "20px" }}>
              {((additions.data ?? []) as Addition[]).map((a) => (
                <li key={a.id}>
                  {date(a.added_at)}: {a.body?.en}
                </li>
              ))}
            </ul>
            <form action={addObjectiveAddition.bind(null, p.id)} style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap", marginTop: "12px" }}>
              <div className="field" style={{ flex: "1 1 320px", marginBottom: 0 }}>
                <label htmlFor="addition">New dated addition</label>
                <input id="addition" name="text" required />
              </div>
              <Button type="submit" sm>Add</Button>
            </form>
          </>
        ) : (
          <form action={addObjective.bind(null, p.id)} style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>
            <div className="field" style={{ flex: "1 1 320px", marginBottom: 0 }}>
              <label htmlFor="objective">New objective</label>
              <input id="objective" name="text" required />
            </div>
            <Button type="submit" sm>Add</Button>
          </form>
        )}
      </section>

      {staff.role === "administrator" && (
        <section aria-labelledby="raised" style={section}>
          <h2 id="raised" className="h-sm">Raised</h2>
          <p style={{ marginTop: "8px" }}>
            <strong>{formatPaise(Number(raised.data ?? 0))}</strong>{" "}
            <span className="small">recorded gifts and offline entries, minus refunds</span>
          </p>
        </section>
      )}
    </>
  );
}
