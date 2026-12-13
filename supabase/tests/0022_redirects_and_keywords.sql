-- 0031: the redirect rules hold in the database (shape, reserved addresses,
-- outside addresses, duplicates, chains, loops), only an administrator writes
-- them, an import is all or nothing, and the target keyword stays private.
-- Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000022a1', 'admin22@example.invalid'),
  ('00000000-0000-4000-8000-0000000022e1', 'editor22@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000022a1', 'admin22@example.invalid', 'Admin 22', 'administrator', true),
  ('00000000-0000-4000-8000-0000000022e1', 'editor22@example.invalid', 'Editor 22', 'editor', true);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000022a1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;

-- Accepted: path, home page, query, language-specific target, encoded Hindi, ticked outside address.
insert into public.redirects (from_path, to_path, status_code, is_external) values
  ('/t22/a', '/schemes', 308, false),
  ('/t22/b', '/', 301, false),
  ('/t22/c', '/search?q=loan#top', 302, false),
  ('/t22/d', '/hi/about', 307, false),
  ('/t22/%E0%A4%8B%E0%A4%A3', '/schemes/', 308, false),
  ('/t22/e', 'https://www.example.org/page?x=1#y', 308, true),
  ('/administrator', '/about', 308, false);

do $$
declare
  bad text[];
  cases constant text[] := array[
    -- old address, new address, status, outside
    ['/', '/schemes', '308', 'f'], ['old', '/schemes', '308', 'f'], ['//evil.example', '/schemes', '308', 'f'],
    ['/t22/q?x=1', '/schemes', '308', 'f'], ['/t22/q/', '/schemes', '308', 'f'], ['/t22 q', '/schemes', '308', 'f'],
    ['/en/t22', '/schemes', '308', 'f'], ['/hi', '/schemes', '308', 'f'], ['/about.html', '/about', '308', 'f'],
    ['/admin', '/schemes', '308', 'f'], ['/Admin/users', '/schemes', '308', 'f'], ['/api/x', '/schemes', '308', 'f'], ['/_next/x', '/schemes', '308', 'f'],
    -- targets that a browser would take off this site, or that are not ticked as outside
    ['/t22/z', '//evil.example', '308', 'f'], ['/t22/z', '/\evil.example', '308', 'f'], ['/t22/z', E'/\t/evil.example', '308', 'f'],
    ['/t22/z', E'/ok\r\nSet-Cookie: x', '308', 'f'], ['/t22/z', 'javascript:alert(1)', '308', 'f'], ['/t22/z', 'https://evil.example', '308', 'f'],
    ['/t22/z', '/x//y', '308', 'f'], ['/t22/z', '/x/../t22/z', '308', 'f'], ['/t22/z', '/x/%2E%2e/t22/z', '308', 'f'], ['/t22/z', '', '308', 'f'],
    ['/t22/z', '/admin/users', '308', 'f'], ['/t22/z', '/en/admin', '308', 'f'], ['/t22/z', '/api/unsubscribe', '308', 'f'],
    ['/t22/z', 'http://plain.example', '308', 't'], ['/t22/z', 'javascript:alert(1)', '308', 't'], ['/t22/z', '//evil.example', '308', 't'],
    ['/t22/z', 'https://good.example@evil.example/', '308', 't'], ['/t22/z', 'https://good.example\@evil.example', '308', 't'], ['/t22/z', '/schemes', '308', 't'],
    ['/t22/z', '/schemes', '200', 'f'],
    -- duplicate, itself (also through a language or a query), loops and chains both ways
    ['/t22/a', '/about', '308', 'f'],
    ['/t22/z', '/t22/z', '308', 'f'], ['/t22/z', '/hi/t22/z', '308', 'f'], ['/t22/z', '/t22/z/?a=1', '308', 'f'],
    ['/schemes', '/t22/a', '308', 'f'], ['/schemes', '/en/t22/a?x=1', '308', 'f'],
    ['/t22/z', '/t22/a', '308', 'f'], ['/t22/z', '/t22/e', '308', 'f'], ['/schemes', '/about', '308', 'f'], ['/about', '/work', '308', 'f']];
begin
  foreach bad slice 1 in array cases loop
    begin
      insert into public.redirects (from_path, to_path, status_code, is_external)
        values (bad[1], bad[2], bad[3]::int, bad[4]::boolean);
      raise exception 'TEST redirect accepted: %', bad;
    exception when raise_exception then
      if sqlerrm like 'TEST%' then raise; end if;
    end;
  end loop;
end $$;

-- A switched-off redirect is out of the way; switching it on runs the checks again, and an edit cannot slip past them.
insert into public.redirects (from_path, to_path, is_active) values ('/t22/z', '/t22/a', false);
do $$
declare change text;
begin
  foreach change in array array['is_active = true', 'to_path = ''//evil.example''', 'to_path = ''https://evil.example'''] loop
    begin
      execute 'update public.redirects set ' || change || ' where from_path = ''/t22/z''';
      raise exception 'TEST redirect update accepted: %', change;
    exception when raise_exception then
      if sqlerrm like 'TEST%' then raise; end if;
    end;
  end loop;
end $$;
update public.redirects set is_active = false where from_path = '/t22/a';
update public.redirects set is_active = true where from_path = '/t22/z';

-- Import: each bad row is named and the good ones are not kept; a clean file is saved.
do $$
declare res jsonb;
begin
  res := public.import_redirects('[{"from_path": "/t22/i1", "to_path": "/about", "status_code": 308},
    {"from_path": "/t22/i1", "to_path": "/work", "status_code": 308},
    {"from_path": "/t22/i2", "to_path": "//evil.example", "status_code": 308},
    {"from_path": "/about", "to_path": "/t22/i1", "status_code": 308},
    {"from_path": "/t22/i3", "to_path": "/work", "status_code": 301}]');
  if (select array_agg((p ->> 'row')::int) from jsonb_array_elements(res) p) is distinct from array[2, 3, 4] then
    raise exception 'TEST import reported the wrong rows: %', res;
  end if;
  if exists (select 1 from public.redirects where from_path like '/t22/i%') then raise exception 'TEST import kept rows from a bad file'; end if;

  res := public.import_redirects('[{"from_path": "/t22/i1", "to_path": "/about", "status_code": 308},
    {"from_path": "/t22/i2", "to_path": "https://example.org", "status_code": 302, "is_external": true}]');
  if res <> '[]' or (select count(*) from public.redirects where from_path like '/t22/i%' and is_active and created_by = auth.uid()) <> 2 then
    raise exception 'TEST clean import failed: %', res;
  end if;
end $$;

-- An editor can neither add, import, change nor delete.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000022e1', true);
do $$
declare n int;
begin
  begin
    insert into public.redirects (from_path, to_path) values ('/t22/editor', '/work');
    raise exception 'TEST editor added a redirect';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.import_redirects('[{"from_path": "/t22/editor", "to_path": "/work", "status_code": 308}]');
    raise exception 'TEST editor imported a redirect';
  exception when insufficient_privilege then null;
  end;
  update public.redirects set is_active = false;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST editor changed redirects'; end if;
  delete from public.redirects;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST editor deleted redirects'; end if;
end $$;
reset role;

-- Visitors: active redirects only, no import, no keyword.
set local role anon;
do $$
begin
  if not exists (select 1 from public.redirects_public where from_path = '/t22/z')
     or exists (select 1 from public.redirects_public where from_path = '/t22/a') then
    raise exception 'TEST visitors see the wrong redirects';
  end if;
  begin
    perform public.import_redirects('[]');
    raise exception 'TEST anon may import redirects';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and column_name = 'target_keyword'
               and table_name not in ('article_translations', 'page_translations')) then
    raise exception 'TEST the target keyword is exposed in a view';
  end if;
end $$;

rollback;
