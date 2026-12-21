import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;

let nextId = 1;
const MAX_ROWS = 1000; // as supabase/config.toml: a longer answer is cut without an error

/** Test stand-in for the few supabase-js calls the worker makes, over plain arrays. `unique` names each table's unique columns. */
export function fakeDb(tables: Record<string, Row[]>, unique: Record<string, string[]> = {}) {
  const from = (name: string) => {
    const all = () => (tables[name] ??= []);
    const tests: ((r: Row) => boolean)[] = [];
    let error: { message: string; code?: string } | null = null;
    let [first, last] = [0, Infinity];
    let sort: [string, boolean] | null = null;
    const value = (r: Row, k: string) => (k.includes("->>") ? (r[k.split("->>")[0]!] as Row | undefined)?.[k.split("->>")[1]!] : r[k]);
    const clash = (a: Row, keys: string[]) => all().some((b) => keys.every((k) => a[k] === b[k]));
    const result = () => {
      let data = run();
      if (sort && Array.isArray(data)) {
        const [k, asc] = sort;
        const key = (r: Row) => String(value(r, k) ?? "");
        // Rows here get no default timestamps, so ties keep insertion order: newest first when descending.
        data = (asc ? [...data] : [...data].reverse()).sort((a: Row, b: Row) => (key(a) === key(b) ? 0 : (key(a) < key(b)) === asc ? -1 : 1));
      }
      return { data: Array.isArray(data) ? data.slice(first, Math.min(last + 1, first + MAX_ROWS)) : data, error };
    };
    const one = async () => {
      const { data, error } = result();
      return { data: (data as Row[])[0] ?? null, error };
    };
    let run = (): unknown => all().filter((r) => tests.every((t) => t(r)));
    const q: Record<string, unknown> = {};
    const step = (fn: (...a: never[]) => void) => (...a: unknown[]) => (fn(...(a as never[])), q);
    Object.assign(q, {
      select: step(() => {}),
      order: step((k: string, o: { ascending?: boolean } = {}) => (sort = [k, o.ascending !== false])),
      limit: step(() => {}),
      eq: step((k: string, v: unknown) => tests.push((r) => value(r, k) === v)),
      neq: step((k: string, v: unknown) => tests.push((r) => value(r, k) !== v)),
      not: step((k: string, _is: string, v: unknown) => tests.push((r) => (r[k] ?? null) !== v)),
      range: step((from: number, to: number) => ([first, last] = [from, to])),
      is: step((k: string, v: unknown) => tests.push((r) => (r[k] ?? null) === v)),
      in: step((k: string, v: unknown[]) => tests.push((r) => v.includes(r[k]))),
      lt: step((k: string, v: string) => tests.push((r) => String(r[k]) < v)),
      insert: step((rows: Row | Row[]) => {
        const added = [rows].flat().map((r) => ({ id: String(nextId++), ...r }));
        run = () => {
          if (added.some((r) => clash(r, unique[name] ?? ["id"]))) return (error = { message: "duplicate key value violates unique constraint", code: "23505" }), [];
          return all().push(...added), added;
        };
      }),
      upsert: step((row: Row, { onConflict }: { onConflict: string }) => {
        const added = { id: String(nextId++), ...row };
        run = () => (clash(added, onConflict.split(",")) ? [] : (all().push(added), [added]));
      }),
      update: step((v: Row) => {
        const matching = run;
        run = () => (matching() as Row[]).map((r) => Object.assign(r, v));
      }),
      delete: step(() => {
        run = () => void (tables[name] = all().filter((r) => !tests.every((t) => t(r))));
      }),
      single: one,
      maybeSingle: one,
      then: (done: (r: unknown) => void) => done(result()),
    });
    return q;
  };
  return { from } as unknown as SupabaseClient;
}
