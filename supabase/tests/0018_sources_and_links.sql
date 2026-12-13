-- Scheme sources (0004) and broken links (0006): every staff member reads them,
-- only administrators change a source, and nobody signed in writes run history
-- or scan results. Visitors see none of it. Rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000018e1', 'editor18@example.invalid'),
  ('00000000-0000-4000-8000-0000000018a1', 'admin18@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000018e1', 'editor18@example.invalid', 'Editor', 'editor', true),
  ('00000000-0000-4000-8000-0000000018a1', 'admin18@example.invalid', 'Admin', 'administrator', true);
insert into public.sources (id, name, base_url, access_method, licence, adapter_key) values
  ('00000000-0000-4000-8000-0000000018b1', 'Source', 'https://example.invalid/a', 'feed', 'none published', 'test18');
insert into public.source_runs (source_id, status, error) values ('00000000-0000-4000-8000-0000000018b1', 'failed', 'down');
insert into public.link_scan_results (url, found_on, status_code) values ('https://example.invalid/dead', '/en', 404);

-- Editor: reads everything, changes nothing.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000018e1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.sources where adapter_key = 'test18') <> 1
     or (select count(*) from public.source_runs where error = 'down') <> 1
     or (select count(*) from public.link_scan_results where found_on = '/en') <> 1 then
    raise exception 'sources test failed: an editor cannot read sources, runs or broken links';
  end if;
  update public.sources set is_enabled = true where adapter_key = 'test18';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'sources test failed: an editor switched a source on'; end if;
  begin
    insert into public.sources (name, base_url, access_method, licence, adapter_key) values ('X', 'https://example.invalid', 'feed', 'x', 'test18b');
    raise exception 'sources test failed: an editor added a source';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Administrator: changes a source, but not its history or the scan results.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000018a1', true);
set local role authenticated;
do $$
declare n int;
begin
  update public.sources set is_enabled = true where adapter_key = 'test18';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'sources test failed: an administrator cannot switch a source on'; end if;
  begin
    insert into public.sources (name, base_url, access_method, licence, adapter_key) values ('X', 'https://example.invalid', 'feed', 'x', 'test18');
    raise exception 'sources test failed: two sources share a reader';
  exception when unique_violation then null;
  end;
  begin
    insert into public.source_runs (source_id) values ('00000000-0000-4000-8000-0000000018b1');
    raise exception 'sources test failed: an administrator wrote run history';
  exception when insufficient_privilege then null;
  end;
  delete from public.link_scan_results;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'sources test failed: an administrator deleted scan results'; end if;
end $$;
reset role;

-- Visitors: refused or empty.
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '{}', true);
set local role anon;
do $$
declare t text; n int;
begin
  foreach t in array array['sources', 'source_runs', 'link_scan_results', 'cache_refresh_queue'] loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n <> 0 then raise exception 'sources test failed: visitors can read %', t; end if;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

select 'sources and links: pass' as result;

rollback;
