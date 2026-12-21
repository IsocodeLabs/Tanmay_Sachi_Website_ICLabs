// Dry-run the Supabase migrations and DB tests on an in-process Postgres (PGlite)
// with Supabase's roles and its `auth` and `storage` schemas stubbed (throwaway-db.mjs).
// Nothing touches a real database.
//
//   npm run db:test   (from the repository root; needs only npm install)
//   or: node supabase/scripts/pg-dry-run.mjs supabase
//
// Runs migrations/*.sql in name order, then seed.sql, then tests/*.sql in name
// order. Each test file raises on failure. Exits non-zero if anything fails.
// All of it runs twice, each time on a fresh database: under Supabase's old default
// privileges (what existing projects may still have), which catches extra rights, and
// under its new ones, which catches missing grants (tests/0027).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { NEW_DEFAULTS, OLD_DEFAULTS, migrations, openDb } from "./throwaway-db.mjs";

const dir = process.argv[2];
if (!dir) throw new Error("usage: node pg-dry-run.mjs <supabase dir>");

for (const [name, defaults] of [["old", OLD_DEFAULTS], ["new", NEW_DEFAULTS]]) {
  console.log(`== under Supabase's ${name} default privileges`);
  const db = await openDb(defaults);

  const run = async (file) => {
    try {
      const res = await db.exec(readFileSync(file, "utf8"));
      const last = res.at(-1)?.rows?.[0];
      console.log("ok  ", file.split(/[\\/]/).slice(-2).join("/"), last ? JSON.stringify(last) : "");
    } catch (e) {
      console.log("FAIL", file, `(${name} defaults)`, "\n   ", e.message);
      process.exitCode = 1;
      await db.exec("rollback; reset role;").catch(() => {});
    }
  };

  for (const m of migrations(dir)) await run(join(dir, "migrations", m.name));
  await run(join(dir, "seed.sql"));
  for (const f of readdirSync(join(dir, "tests")).sort()) await run(join(dir, "tests", f));
  await db.close();
}
