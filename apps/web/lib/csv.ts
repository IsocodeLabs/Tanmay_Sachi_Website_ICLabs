/*
 * CSV for admin exports (TDD §9.1 "export"). Quotes every cell, and defuses
 * spreadsheet formula injection: a cell a visitor typed that starts with
 * = + - @ (or a tab / carriage return) would run as a formula in Excel.
 */
export function toCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/**
 * Rows from CSV, or from cells pasted out of Excel / Google Sheets (tab-separated), keyed by the
 * header row. Quoted cells may hold commas, quotes ("") and line breaks. Empty cells are left out.
 */
export function fromCsv(text: string): Record<string, string>[] {
  const sep = text.split("\n", 1)[0]!.includes("\t") ? "\t" : ",";
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) rows.at(-1)!.push(cell), (cell = "");
    else if (c === "\n") rows.at(-1)!.push(cell.replace(/\r$/, "")), (cell = ""), rows.push([]);
    else cell += c;
  }
  rows.at(-1)!.push(cell.replace(/\r$/, ""));
  const [header = [], ...body] = rows.filter((r) => r.some((v) => v.trim()));
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(r.flatMap((v, i) => (keys[i] && v.trim() ? [[keys[i], v.trim()]] : []))));
}
