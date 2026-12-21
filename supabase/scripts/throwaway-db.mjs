// An in-process Postgres (PGlite) with Supabase's roles and its `auth` and `storage`
// schemas stubbed, for the scripts in this folder. Nothing touches a real database.
//
// The stub auth.uid() reads the `request.jwt.claim.sub` setting and auth.jwt()
// reads `request.jwt.claims`, so a test can impersonate someone with:
//   select set_config('request.jwt.claim.sub', '<uuid>', true);
//   select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
//   set local role authenticated;
// shortcut: storage is two bare tables, enough to run the *_storage.sql migrations; what their
// policies allow is checked on a real instance.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const OLD_DEFAULTS = `
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;
// Supabase's new defaults, as its dashboard sets them.
export const NEW_DEFAULTS = `${OLD_DEFAULTS}
  alter default privileges in schema public revoke select, insert, update, delete on tables from anon, authenticated, service_role;
  alter default privileges in schema public revoke execute on functions from anon, authenticated, service_role;`;

export async function openDb(defaults) {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    ${defaults}
    create schema auth; grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text);
    alter table storage.objects enable row level security;
  `);
  return db;
}

/** Every migration in number order. The text has no carriage returns, whatever the checkout did. */
export const migrations = (dir) =>
  readdirSync(join(dir, "migrations")).sort().map((name) => ({
    name,
    number: Number(name.slice(0, 4)),
    sql: readFileSync(join(dir, "migrations", name), "utf8").replace(/\r/g, ""),
  }));
