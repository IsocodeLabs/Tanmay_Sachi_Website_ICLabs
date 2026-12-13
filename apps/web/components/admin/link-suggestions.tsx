import type { Suggestion } from "@/lib/admin/link-suggestions";

/** Published items worth linking to from a saved article or site page. */
export function LinkSuggestions({ items }: { items: Suggestion[] }) {
  return (
    <section aria-labelledby="link-suggestions" style={{ border: "1px solid var(--rule)", padding: "20px", margin: "24px 0" }}>
      <h2 id="link-suggestions" className="h-sm">Suggested links</h2>
      <p className="small" style={{ margin: "6px 0 0" }}>
        Published items that share a keyword, category or pillar with this one as last saved, and are not linked from it yet.
      </p>
      {items.length === 0 ? (
        <p className="small" style={{ marginTop: "12px" }}>Nothing to suggest. A target keyword helps find matches.</p>
      ) : (
        <ul style={{ margin: "12px 0 0", padding: 0, listStyle: "none" }}>
          {items.map((s) => (
            <li key={s.path} className="small" style={{ padding: "4px 0", overflowWrap: "anywhere" }}>
              <a className="tlink" href={`/en${s.path}`} target="_blank" rel="noreferrer">{s.title}</a> · {s.path} ({s.why})
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
