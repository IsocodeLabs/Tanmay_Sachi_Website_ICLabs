// Rehearses upgrading a database that already holds rows: 0001 to 0007 and the made-up rows of
// upgrade-rows-0007.sql, then the very file upgrade-sql.mjs writes for the live database, then
// seed.sql and every SQL test. Part of `npm run db:test`; nothing touches a real database.
// It fails if the file runs on a database at any other migration, if a row it should refuse gets
// through, or if a row that was there before is lost or altered.
// Once the live database is up to date this can go, or start from the migration live is then at.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { NEW_DEFAULTS, OLD_DEFAULTS, migrations, openDb } from "./throwaway-db.mjs";
import { REFUSED_ROWS, upgradeSql } from "./upgrade-sql.mjs";

const FROM = 7;
const dir = process.argv[2];
if (!dir) throw new Error("usage: node upgrade-rehearsal.mjs <supabase dir>");
const read = (...path) => readFileSync(join(dir, ...path), "utf8");
const all = migrations(dir);
const { sql, guard } = await upgradeSql(dir, FROM);

// One row per entry of REFUSED_ROWS, in the same order: allowed at 0007, refused later.
const BAD_ROWS = [
  "insert into public.projects (slug, status, is_published) values ('bad', 'completed', true)",
  "insert into public.documents (kind, title, media_id, is_published) values ('policy', '{\"en\":\"bad\"}', '71000000-0000-4000-8000-000000000003', true)",
  "insert into public.metrics (key) values ('bad')",
  "insert into public.alert_subscriptions (channel, address, locale, consent_notice_version) values ('sms', '98765 43210', 'en', 'v1')",
  "insert into public.alert_subscriptions (channel, address, locale, states, consent_notice_version) values ('email', 'bad@example.org', 'en', '{Haryana}', 'v1')",
  "insert into public.notification_events (scheme_id, kind) values ('78000000-0000-4000-8000-000000000001', 'scheme_changed')",
  "insert into public.donation_intents (amount_paise, frequency, name, email, pan_ciphertext, pan_key_version, consent_notice_version, locale) values (100, 'once', 'x', 'x@example.org', '\\x00', 'k', 'v1', 'en')",
  "insert into public.schemes (slug, title, source_url) values ('bad', 'Bad', 'www.example.org')",
];
assert.equal(BAD_ROWS.length, REFUSED_ROWS.length);

/** The message the statement stops with, or null. Leaves the database as it was. */
const stops = async (db, statements) => {
  try {
    await db.exec(`begin; ${statements}`);
    return null;
  } catch (e) {
    return e.message;
  } finally {
    await db.exec("rollback");
  }
};

/** Every row of every table, as text without the columns 0034 drops (always empty here, or the file refuses). */
const rows = async (db) => {
  const found = new Map();
  const tables = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1");
  for (const { relname } of tables.rows) {
    const res = await db.query(`select to_jsonb(t) - 'pan_ciphertext' - 'pan_key_version' as row from public.${relname} t`);
    found.set(relname, res.rows.map((r) => r.row));
  }
  return found;
};

// The list names no harmless row: each one is accepted until its migration, which stops on it.
{
  const db = await openDb(NEW_DEFAULTS);
  for (const m of all) {
    for (const [i, [number]] of REFUSED_ROWS.entries()) {
      if (number !== m.number) continue;
      assert.equal(await stops(db, BAD_ROWS[i]), null);
      assert.ok(await stops(db, `${BAD_ROWS[i]}; ${m.sql}`), `${m.name} accepts: ${BAD_ROWS[i]}`);
    }
    await db.exec(m.sql);
    if (m.number === FROM) await db.exec(read("scripts", "upgrade-rows-0007.sql"));
  }
  await db.close();
}

for (const [name, defaults] of [["old", OLD_DEFAULTS], ["new", NEW_DEFAULTS]]) {
  console.log(`== upgrade of a database with rows, under Supabase's ${name} default privileges`);
  const db = await openDb(defaults);
  for (const m of all.filter((x) => x.number < FROM)) await db.exec(m.sql);
  assert.match(await stops(db, guard), /not exactly at migration 0007:\nmissing/, "ran one migration too early");
  await db.exec(all.find((m) => m.number === FROM).sql);
  await db.exec(read("scripts", "upgrade-rows-0007.sql"));

  // What the dashboard makes when nobody picks a role: a policy for everyone.
  assert.match(await stops(db, `create policy stray on public.leads for select using (true); ${guard}`), /not expected: public\.leads policy stray r for public/);

  for (const [i, [, repair]] of REFUSED_ROWS.entries()) {
    const refusal = await stops(db, `${BAD_ROWS[i]}; ${guard}`);
    assert.ok(refusal?.startsWith("Nothing was changed. Repair these rows first:") && refusal.includes(repair), `not refused: ${BAD_ROWS[i]} (${refusal})`);
    assert.equal(refusal.split("\n- ").length, 2, `more than one reason: ${refusal}`);
  }
  console.log(`ok   ${BAD_ROWS.length} kinds of row a later migration refuses are named before anything changes`);

  // A failure in the middle leaves nothing behind: the database is still exactly at 0007.
  await assert.rejects(db.exec(sql.replace(/\ncommit;\n/, "\nselect 1 / 0;\ncommit;\n")), /division by zero/);
  await db.exec("rollback");
  assert.equal(await stops(db, guard), null, "a failed run left something behind");

  const before = await rows(db);
  for (const [table, list] of before)
    assert.ok(list.length > 0, `upgrade-rows-0007.sql has no row for ${table}`);
  const check = (await db.exec(sql)).at(-1).rows;
  assert.deepEqual(check.filter((r) => r.result !== "PASS"), []);
  assert.equal(check.length, 6);

  const after = await rows(db);
  for (const [table, list] of before) {
    const columns = Object.keys(list[0]);
    const text = (row) => JSON.stringify(columns.map((c) => row[c]));
    const kept = after.get(table).filter((row) => row.key !== "rank_tracking"); // the one row a migration adds (0044)
    assert.deepEqual(kept.map(text).sort(), list.map(text).sort(), `rows of ${table} were lost or altered`);
  }
  const total = [...before.values()].reduce((n, list) => n + list.length, 0);
  console.log(`ok   ${total} rows in ${before.size} tables are as they were; ${check.length} checks PASS`);

  assert.match(await stops(db, guard), /not exactly at migration 0007:/, "ran twice");
  await db.exec(read("seed.sql"));
  for (const f of readdirSync(join(dir, "tests")).sort()) {
    try {
      await db.exec(read("tests", f));
    } catch (e) {
      console.log("FAIL", `tests/${f} after the upgrade (${name} defaults)`, "\n   ", e.message);
      process.exitCode = 1;
      await db.exec("rollback; reset role;").catch(() => {});
    }
  }
  if (!process.exitCode) console.log("ok   refuses to run again; seed.sql and every SQL test pass on the upgraded rows");
  await db.close();
}
