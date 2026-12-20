const PAGE = 1000;

/** Every row of a query. The API cuts a longer answer at max_rows without an error, so `page` must also order by a unique column. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw new Error(error.message);
    if (!(data as T[]).length) return out;
    out.push(...(data as T[]));
  }
}
