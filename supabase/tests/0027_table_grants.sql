-- Staff and the background service can reach every table, view, sequence and function
-- in public (0037). Once 0037 has run, new tables and views give them no read or write
-- rights, so a migration that forgets its grants fails here. New functions stay callable
-- through PUBLIC; this catches one whose PUBLIC right was revoked without granting
-- service_role. Row-level security still decides which rows; views stay read-only (tests/0001).

begin;

do $$
declare bad text;
begin
  select string_agg(c.relname || ':' || r.name || ':' || p.priv, ', ') into bad
    from pg_catalog.pg_class c
   cross join unnest(array['authenticated', 'service_role']) as r(name)
   cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) as p(priv)
   where c.relnamespace = 'public'::regnamespace
     and (c.relkind in ('r', 'p') or (c.relkind = 'v' and p.priv = 'SELECT'))
     and not has_table_privilege(r.name, c.oid, p.priv);
  if bad is not null then raise exception 'not granted (grant it in the migration that creates it): %', bad; end if;

  select string_agg(c.relname || ':' || r.name, ', ') into bad
    from pg_catalog.pg_class c
   cross join unnest(array['authenticated', 'service_role']) as r(name)
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
     and not has_sequence_privilege(r.name, c.oid, 'USAGE');
  if bad is not null then raise exception 'sequences not granted: %', bad; end if;

  select string_agg(f.oid::regprocedure::text, ', ') into bad
    from pg_catalog.pg_proc f
   where f.pronamespace = 'public'::regnamespace and not has_function_privilege('service_role', f.oid, 'EXECUTE');
  if bad is not null then raise exception 'functions the background service cannot call: %', bad; end if;
end $$;

select 'table grants: pass' as result;

rollback;
