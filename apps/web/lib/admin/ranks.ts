/* One finished lookup of a keyword (0044). No position: our site was not among the first `depth` results. */
export type Lookup = { position: number | null; url: string | null; checked_at: string; depth: number };

export const placeText = (l: Lookup) => (l.position === null ? `Not in the first ${l.depth}` : String(l.position));

/** The change from the lookup before, in words. Position 1 is the best, so a smaller number is "up". */
export function changeText(latest: Lookup, before?: Lookup) {
  if (!before) return "First check";
  if (latest.position === before.position) return "No change";
  if (before.position === null) return `Up from outside the first ${before.depth}`;
  if (latest.position === null) return `Down from ${before.position}`;
  const by = before.position - latest.position;
  return by > 0 ? `Up ${by}` : `Down ${-by}`;
}

/** Four decimals: one lookup costs a fraction of a cent. */
export const usd = (n: number) => `US$${n.toFixed(4)}`;
