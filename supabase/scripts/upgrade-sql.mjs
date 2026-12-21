// Writes one SQL file holding every migration after a given number, to paste into the
// Supabase SQL editor (docs/operations.md, "Bring a database up to date in one step").
//
//   npm run db:upgrade-file -- 0007   (from the repository root) writes supabase/upgrade-from-0007.sql
//
// The file refuses to run unless the database is exactly as the migrations up to that number
// leave it, and unless its rows fit the newer rules. Then it runs as one transaction and
// ends with a check: one row per area, PASS or FAIL. The file is not committed.
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NEW_DEFAULTS, migrations, openDb } from "./throwaway-db.mjs";

// What a database holds, one line per fact, compared with the same list made from the migrations.
// shortcut: check expressions, policy conditions and view queries are compared by name only, because
// Postgres versions print them differently; the function text, which carries most rules, is compared whole.
// Column defaults, view options and function settings are not compared: no migration changes only those.
// rls_auto_enable is Supabase's own helper (docs: database/postgres/event-triggers), not ours.
const FACTS = `
create or replace function pg_temp.schema_facts() returns table (area text, fact text)
language sql set search_path = '' as $facts$
  with rel as (
    select c.*, n.nspname || '.' || c.relname as label from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname in ('public', 'app')
  ), fn as (
    select p.*, n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')' as label
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace and n.nspname in ('public', 'app')
     where p.proname <> 'rls_auto_enable'
  )
  select 'Tables and columns', label || ' (' || case relkind when 'v' then 'view' when 'r' then 'table' else relkind::text end || ')'
    from rel where relkind not in ('i', 'I', 't')
  union all
  select 'Tables and columns', r.label || '.' || a.attname || ' ' || pg_catalog.format_type(a.atttypid, a.atttypmod)
         || case when a.attnotnull then ' not null' else '' end || case when a.attgenerated <> '' then ' generated' else '' end
    from rel r join pg_catalog.pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
   where r.relkind in ('r', 'p', 'v', 'm')
  union all
  select 'Tables and columns', n.nspname || '.' || t.typname || ' allows ' || e.enumlabel
    from pg_catalog.pg_enum e join pg_catalog.pg_type t on t.oid = e.enumtypid
    join pg_catalog.pg_namespace n on n.oid = t.typnamespace and n.nspname in ('public', 'app')
  union all
  -- Newer Postgres versions also list "not null" as a constraint; the columns above already say it.
  select 'Rules on rows', r.label || ' ' || c.conname from rel r join pg_catalog.pg_constraint c on c.conrelid = r.oid and c.contype <> 'n'
  union all
  select 'Rules on rows', label || ' (index)' from rel where relkind = 'i'
  union all
  select 'Functions', label || ' ' || pg_catalog.md5(pg_catalog.replace(prosrc, pg_catalog.chr(13), ''))
         || case when prosecdef then ' security definer' else '' end from fn
  union all
  select 'Functions', r.label || ' trigger ' || t.tgname || ' ' || t.tgtype || t.tgenabled::text
    from rel r join pg_catalog.pg_trigger t on t.tgrelid = r.oid and not t.tgisinternal
  union all
  select 'Access policies', label || ' row-level security on' from rel where relrowsecurity and label like 'public.%'
  union all
  select 'Access policies', r.label || ' policy ' || p.polname || ' ' || p.polcmd::text || ' for '
         -- no named role means everyone
         || coalesce((select pg_catalog.string_agg(x.rolname, ',' order by x.rolname) from pg_catalog.pg_roles x where x.oid = any (p.polroles)), 'public')
    from rel r join pg_catalog.pg_policy p on p.polrelid = r.oid
  union all
  select 'Rights', r.label || ' ' || x.who || ' may ' || pg_catalog.string_agg(p.what, ', ' order by p.what)
    from rel r cross join (values ('anon'), ('authenticated'), ('service_role')) x (who)
   cross join (values ('select'), ('insert'), ('update'), ('delete')) p (what)
   where r.relkind in ('r', 'p', 'v', 'm') and pg_catalog.has_table_privilege(x.who, r.oid, p.what)
   group by r.label, x.who
  union all
  select 'Rights', r.label || '.' || a.attname || ' anon may insert'
    from rel r join pg_catalog.pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
   where r.relkind = 'r' and pg_catalog.has_column_privilege('anon', r.oid, a.attnum, 'insert')
  union all
  select 'Rights', f.label || ' ' || x.who || ' may run'
    from fn f cross join (values ('anon'), ('authenticated'), ('service_role')) x (who)
   where pg_catalog.has_function_privilege(x.who, f.oid, 'execute')
  union all
  select 'File storage', 'bucket ' || b.id || case when b.public then ' public' else ' private' end
         || ' ' || coalesce(b.file_size_limit::text, 'any size') || ' ' || coalesce(b.allowed_mime_types::text, 'any type') from storage.buckets b
  union all
  select 'File storage', 'policy ' || p.polname || ' ' || p.polcmd::text from pg_catalog.pg_policy p where p.polrelid = 'storage.objects'::pg_catalog.regclass
$facts$;`;

const DIFFERENCES = `
create or replace function pg_temp.schema_differences(expected text) returns table (area text, difference text)
language sql set search_path = '' as $diff$
  with want as (
    select pg_catalog.split_part(l, '|', 1) as area, pg_catalog.substr(l, pg_catalog.strpos(l, '|') + 1) as fact
      from pg_catalog.string_to_table(pg_catalog.replace(expected, pg_catalog.chr(13), ''), pg_catalog.chr(10)) l where l <> ''
  ), have as (select f.area, f.fact from pg_temp.schema_facts() f)
  select m.area, 'missing: ' || m.fact from (select * from want except select * from have) m
  union all
  select x.area, 'not expected: ' || x.fact from (select * from have except select * from want) x
$diff$;`;

const RIGHTS = "Rights";

// Rows an earlier rule allowed and a later migration refuses, so that the file can name them all
// at once with the repair, instead of stopping at the first with a constraint name.
// upgrade-rehearsal.mjs proves that each one stops the migrations. [migration, repair, query]
export const REFUSED_ROWS = [
  [8, "A completed project that is published needs its outcomes, use of funds and shortfall note, which have no place yet. Set its status to active, upgrade, fill them in the admin, then set it to completed.",
    "select 'project ' || slug from public.projects where status = 'completed' and is_published"],
  [19, "A published document needs its PDF uploaded, and there is nowhere for it yet. Unpublish it, upgrade, upload the PDF in the admin, then publish.",
    "select 'document ' || (title ->> 'en') from public.documents where is_published"],
  [25, "Only the four home page figures are kept (women_supported, people_trained, districts, projects_completed). Rename the figure or delete it.",
    "select 'figure ' || key from public.metrics where key not in ('women_supported', 'people_trained', 'districts', 'projects_completed')"],
  [28, "An alert sign-up needs a lower-case email address, or a phone number with its country code and no spaces. Correct it or delete it.",
    `select 'alert sign-up ' || id from public.alert_subscriptions
      where not case channel when 'email' then address = lower(address) and address ~ '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' else address ~ '^\\+[1-9][0-9]{7,14}$' end`],
  [28, "An alert sign-up may only name states by code (central, IN-HR and so on), at most 40 of them, and at most 50 categories. Correct it or delete it.",
    `select 'alert sign-up ' || id from public.alert_subscriptions
      where not (cardinality(states) <= 40 and cardinality(categories) <= 50
                 and length(array_to_string(states, '')) <= 400 and length(array_to_string(categories, '')) <= 5000
                 and array_to_string(states, ',') ~ '^((central|IN-[A-Z]{2})(,(central|IN-[A-Z]{2}))*)?$')`],
  [28, "A scheme may have one waiting alert event. Delete the older ones, with their outbox rows.",
    "select 'events of scheme ' || scheme_id from public.notification_events where scheme_id is not null group by scheme_id having count(*) > 1"],
  [34, "A donor's PAN is stored, which nothing should have done. Find out where it came from and decide what to do with it before going on.",
    "select 'gift intent ' || id from public.donation_intents where pan_ciphertext is not null"],
  [34, "A scheme's official page must start with http:// or https://. Correct the address or empty it (a published scheme needs one).",
    "select 'scheme ' || slug from public.schemes where source_url !~* '^https?://'"],
];

const factsOf = async (db) => {
  await db.exec(FACTS);
  return (await db.query("select area, fact from pg_temp.schema_facts() order by area, fact")).rows.map((r) => `${r.area}|${r.fact}`);
};

export async function upgradeSql(dir, from) {
  const all = migrations(dir);
  const before = all.filter((m) => m.number <= from);
  const after = all.filter((m) => m.number > from);
  if (before.length === 0 || before[before.length - 1].number !== from) throw new Error(`there is no migration ${from}`);
  if (after.length === 0) throw new Error(`there is nothing after migration ${from}`);
  for (const m of after)
    if (/^\s*(begin|commit|rollback)\s*;/im.test(m.sql)) throw new Error(`${m.name} opens or closes a transaction itself, so it cannot be part of one step`);

  const db = await openDb(NEW_DEFAULTS);
  for (const m of before) await db.exec(m.sql);
  // Rights depend on which defaults the project was created with until 0037, so they are not part of the starting point.
  const start = (await factsOf(db)).filter((f) => !f.startsWith(RIGHTS));
  const body = after.map((m) => `-- ${m.name} ${"-".repeat(60)}\n${m.sql}`).join("\n");
  await db.exec(`begin;\n${body}\ncommit;`); // fails here, not on the real database, if a statement cannot run inside a transaction
  const end = await factsOf(db);
  await db.close();

  const last = after[after.length - 1].name.slice(0, 4);
  const first = String(from).padStart(4, "0");
  const refused = REFUSED_ROWS.filter(([n]) => n > from && Number(last) >= n)
    .map(([, repair, query]) => `  select string_agg(x, ', ') into found from (${query}) q (x);
  if found is not null then problems := problems || E'\\n- ' || found || $fix$: ${repair}$fix$; end if;`).join("\n");

  const guard = `${FACTS}
${DIFFERENCES}
do $guard$
declare
  found text;
  problems text := '';
begin
  select string_agg(difference, E'\\n' order by difference) into found from (
    select d.difference from pg_temp.schema_differences($expected$
${start.join("\n")}
$expected$) d where d.area <> '${RIGHTS}' order by 1 limit 20) x;
  if found is not null then
    raise exception E'Nothing was changed. This database is not exactly at migration ${first}:\\n%', found;
  end if;
${refused}
  if problems <> '' then
    raise exception E'Nothing was changed. Repair these rows first:%', problems;
  end if;
end $guard$;`;

  const check = `select a.area as "check", case when count(d.difference) = 0 then 'PASS' else 'FAIL' end as result,
       coalesce(left(string_agg(d.difference, '; ' order by d.difference), 2000), '') as detail
  from (values ${[...new Set(end.map((f) => f.split("|")[0]))].map((a) => `('${a}')`).join(", ")}) a (area)
  left join pg_temp.schema_differences($expected$
${end.join("\n")}
$expected$) d on d.area = a.area
 group by a.area order by a.area;`;

  return {
    guard, body, included: after.map((m) => m.name),
    sql: `-- Migrations after ${first}, up to ${last}, as one transaction. Made by supabase/scripts/upgrade-sql.mjs; do not edit.
-- It cannot tell which project it is on: read the project's name in the dashboard, and take a backup, before running it.
-- If it stops with an error, nothing was changed.
begin;
set local lock_timeout = '10s';
${guard}

${body}
commit;

-- Every row must say PASS.
${check}
`,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const from = process.argv[2];
  if (!/^\d{4}$/.test(from ?? "")) throw new Error("usage: npm run db:upgrade-file -- 0007   (the newest migration the database has)");
  const dir = join(fileURLToPath(import.meta.url), "..", "..");
  const { sql, included } = await upgradeSql(dir, Number(from));
  const file = join(dir, `upgrade-from-${from}.sql`);
  writeFileSync(file, sql);
  console.log(`${included.join("\n")}\n\n${included.length} migrations, ${Math.round(Buffer.byteLength(sql) / 1024)} KB: ${file}`);
}
