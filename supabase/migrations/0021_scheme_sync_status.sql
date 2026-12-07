-- 0021 Scheme sync status for visitors (GAP 2). The home and schemes pages said
-- "Synced from myScheme, MSME, Startup India and NITI Aayog WEP" whether or not
-- anything had run. This one-row view says which enabled sources have actually
-- synced, when last, and how many changes wait for review. Names and counts
-- only: nothing from source_runs, records or signal details is exposed.

create view public.scheme_sync_public with (security_invoker = false) as
  select coalesce((select array_agg(s.name order by s.name) from public.sources s
                    where s.is_enabled and s.last_success_at is not null), '{}') as sources,
         (select max(s.last_success_at) from public.sources s where s.is_enabled) as last_sync,
         (select count(*) from public.change_signals c where c.status = 'open')::int as awaiting;

grant select on public.scheme_sync_public to anon, authenticated;
