import assert from "node:assert/strict";
import { test } from "node:test";
import { removePublicFiles } from "./purge.ts";

type Store = Parameters<typeof removePublicFiles>[0];

/** A stand-in for the public store. `fails` breaks one call; "silent" deletes nothing and says it went well. */
function store(fails?: "list" | "remove" | "silent" | "check") {
  let files = ["480.webp", "960.webp"];
  let lists = 0;
  const error = { name: "StorageError" };
  return {
    left: () => files.length,
    api: {
      list: async () => (fails === "list" || (fails === "check" && ++lists > 1) ? { data: null, error } : { data: files.map((name) => ({ name })), error: null }),
      remove: async (paths: string[]) => {
        if (fails === "remove") return { data: null, error };
        if (fails !== "silent") files = files.filter((f) => !paths.includes(`h/${f}`));
        return { data: [], error: null };
      },
    } as unknown as Store,
  };
}

test("public files count as deleted only when the store has none left", async () => {
  const ok = store();
  assert.deepEqual(await removePublicFiles(ok.api, "h"), ["h/480.webp", "h/960.webp"]);
  assert.equal(ok.left(), 0);
  assert.deepEqual(await removePublicFiles(ok.api, "h"), []); // a second try finds nothing left
  assert.deepEqual(await removePublicFiles(ok.api, null), []); // never published
  for (const fault of ["list", "remove", "silent", "check"] as const) assert.equal(await removePublicFiles(store(fault).api, "h"), null, fault);
});
