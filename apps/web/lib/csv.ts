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
