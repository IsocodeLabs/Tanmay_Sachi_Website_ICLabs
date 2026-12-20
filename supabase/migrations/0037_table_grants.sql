-- 0037 Writes out the table and function rights that staff and the background service
-- used to get from Supabase's defaults. Changes no row.

-- Supabase is changing its defaults so that new tables, views and functions in public
-- give the API roles no rights. 0008 to 0036 relied on the old defaults, so on a database
-- with the new ones staff and the background service would be refused. This grants what
-- the old defaults gave and changes nothing where they still apply: views stay read-only
-- for signed-in accounts (0034) and the anonymous role gets nothing. From here on, grant
-- in the migration that creates the object; tests/0027 fails otherwise.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
do $$
declare t text;
begin
  for t in select c.relname from pg_catalog.pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') loop
    execute format('grant all on public.%I to authenticated', t);
  end loop;
end $$;
