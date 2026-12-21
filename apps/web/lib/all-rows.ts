const PAGE = 1000;

type Page<T> = { data: T[] | null; error: { message: string } | null };

/**
 * Every row of a query, as the worker's all-rows.ts does it. The API cuts a longer answer at
 * max_rows without an error, so `page` must also order by a unique column.
 */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<Page<T>>): Promise<{ data: T[]; error: Page<T>["error"] }> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error || !data?.length) return { data: rows, error };
    rows.push(...data);
  }
}
