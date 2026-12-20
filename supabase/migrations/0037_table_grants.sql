-- 0037 Writes out the table and function rights that staff and the background service
-- used to get from Supabase's defaults, and sets the new defaults on every project. Changes no row.

-- Supabase is changing its defaults so that new tables and views in public give the API
-- roles no read or write rights, and new functions no EXECUTE granted to them by name.
-- New functions stay callable by every role through PUBLIC (a Postgres default a schema
-- setting cannot remove), so keep revoking from public as before. 0008 to 0036 relied on
-- the old defaults, so on a database with the new ones staff and the background service
-- would be refused. This grants what the old defaults gave and changes nothing where they
-- still apply: views stay read-only for signed-in accounts (0034) and the anonymous role
-- gets nothing. The last two lines set the new defaults for staff and the background
-- service, as 0001 did for anon, so new tables, views and functions get the same rights on
-- every project, whether or not Supabase has switched it yet. From here on, grant in the
-- migration that creates the object; tests/0027 fails otherwise.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
do $$
declare t text;
begin
  for t in select c.relname from pg_catalog.pg_class c
            -- only tables protected by row-level security (all of ours, tests/0001): never open an unprotected one
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relrowsecurity loop
    execute format('grant all on public.%I to authenticated', t);
  end loop;
end $$;
alter default privileges in schema public revoke select, insert, update, delete on tables from authenticated, service_role;
alter default privileges in schema public revoke execute on functions from authenticated, service_role;
