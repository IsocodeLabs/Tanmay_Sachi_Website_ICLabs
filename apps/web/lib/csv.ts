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
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell.replace(/\r$/, ""));
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) endCell();
    else if (c === "\n") {
      endCell();
      rows.push(row);
      row = [];
    } else cell += c;
  }
  endCell();
  rows.push(row);
  const [header = [], ...body] = rows.filter((r) => r.some((v) => v.trim()));
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(r.flatMap((v, i) => (keys[i] && v.trim() ? [[keys[i], v.trim()]] : []))));
}
