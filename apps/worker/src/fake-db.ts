import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;

/** Test stand-in for the few supabase-js calls the link scan and the refresh queue make, over plain arrays. */
export function fakeDb(tables: Record<string, Row[]>) {
  let nextId = 1;
  const from = (name: string) => {
    const all = () => (tables[name] ??= []);
    const tests: ((r: Row) => boolean)[] = [];
    let run = (): unknown => all().filter((r) => tests.every((t) => t(r)));
    const q: Record<string, unknown> = {};
    const step = (fn: (...a: never[]) => void) => (...a: unknown[]) => (fn(...(a as never[])), q);
    Object.assign(q, {
      select: step(() => {}),
      order: step(() => {}),
      limit: step(() => {}),
      eq: step((k: string, v: unknown) => tests.push((r) => r[k] === v)),
      is: step((k: string, v: unknown) => tests.push((r) => (r[k] ?? null) === v)),
      in: step((k: string, v: unknown[]) => tests.push((r) => v.includes(r[k]))),
      lt: step((k: string, v: string) => tests.push((r) => String(r[k]) < v)),
      insert: step((rows: Row | Row[]) => {
        const added = [rows].flat().map((r) => ({ id: String(nextId++), ...r }));
        run = () => (all().push(...added), added);
      }),
      update: step((v: Row) => {
        const matching = run;
        run = () => (matching() as Row[]).map((r) => Object.assign(r, v));
      }),
      delete: step(() => {
        run = () => void (tables[name] = all().filter((r) => !tests.every((t) => t(r))));
      }),
      single: async () => ({ data: (run() as Row[])[0] ?? null, error: null }),
      then: (done: (r: unknown) => void) => done({ data: run(), error: null }),
    });
    return q;
  };
  return { from } as unknown as SupabaseClient;
}
