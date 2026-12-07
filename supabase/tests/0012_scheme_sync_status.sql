-- Scheme sync status (0021): visitors see only enabled sources that have synced,
-- the last sync time and the open review count.
-- Runs as the table owner then the anonymous role, in a transaction; rolls back.

begin;

insert into public.sources (name, base_url, access_method, licence, adapter_key, is_enabled, last_success_at) values
  ('Synced source', 'https://example.invalid/a', 'feed', 'none published', 'test_synced', true, '2026-12-01T00:30:00Z'),
  ('Never synced', 'https://example.invalid/b', 'feed', 'none published', 'test_never', true, null),
  ('Switched off', 'https://example.invalid/c', 'feed', 'none published', 'test_off', false, '2026-12-05T00:00:00Z');
insert into public.change_signals (kind, detail) values ('new', '{}'), ('new', '{}');

set local role anon;
do $$
declare r record;
begin
  select * into r from public.scheme_sync_public;
  if r.sources <> array['Synced source'] or r.last_sync <> '2026-12-01T00:30:00Z'::timestamptz or r.awaiting < 2 then
    raise exception 'scheme sync status test failed: %', row_to_json(r);
  end if;
end $$;

rollback;
