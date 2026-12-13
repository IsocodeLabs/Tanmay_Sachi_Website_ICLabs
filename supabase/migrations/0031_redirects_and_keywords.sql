-- 0031 Redirect manager rules and bulk import (TDD §10.6), and the target
-- keyword behind the content check in the article and page editors.

-- Redirects -------------------------------------------------------------------

-- Set only by the administrator who ticked "outside address".
alter table public.redirects add column is_external boolean not null default false;

-- The part of an address a redirect is matched on: no query, no trailing slash,
-- no language. apps/web/lib/redirects.ts looks a visitor's address up the same way.
create function app.redirect_key(p text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(regexp_replace(regexp_replace(regexp_replace(
           p, '[?#].*$', ''), '/+$', ''), '^/(en|hi)(?=/|$)', ''), ''), '/')
$$;

-- Every rule about a redirect, with messages the admin shows as they are.
-- A trigger and not constraints, so rows saved before this migration stay put.
-- Allowed characters are listed, which keeps out backslashes, spaces and control
-- characters that browsers rewrite into another address.
create function app.check_redirect() returns trigger
language plpgsql set search_path = '' as $$
declare
  seg constant text := '[A-Za-z0-9_~!$&''()*+,;=:@%.-]+';
  rest constant text := '([?#][][A-Za-z0-9_~!$&''()*+,;=:@%./?#-]*)?$';
  reserved constant text := '^/(admin|api|_next|_vercel)(/|$)';
  target text := app.redirect_key(new.to_path);
  other public.redirects;
begin
  -- Switching off is always possible.
  if tg_op = 'UPDATE' and not new.is_active and (new.from_path, new.to_path, new.status_code, new.is_external)
       is not distinct from (old.from_path, old.to_path, old.status_code, old.is_external) then
    return new;
  end if;

  if new.from_path is null or new.from_path !~ ('^(/' || seg || ')+$') then
    raise exception 'The old address must be a path on this site, such as /old-page, with nothing from ? or # onwards. The home page cannot be redirected.';
  elsif new.from_path ~ '^/(en|hi)(/|$)' then
    raise exception 'Leave the language (/en or /hi) out of the old address. One redirect covers both languages.';
  elsif lower(new.from_path) ~ reserved then
    raise exception 'Addresses under /admin, /api and /_next cannot be redirected.';
  elsif new.from_path like '%.%' then
    raise exception 'An address with a dot in it (a file, such as /about.html) cannot be redirected here.';
  end if;

  if new.is_external then
    if new.to_path is null or new.to_path !~* ('^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z0-9-]{2,}(:[0-9]{1,5})?(/(' || seg || '|/)*)?' || rest) then
      raise exception 'An outside address must be a full web address starting with https://.';
    end if;
    target := null;
  elsif new.to_path is null or new.to_path !~ ('^(/|(/' || seg || ')+/?)' || rest)
        or new.to_path ~* '^[^?#]*/(\.|%2e){1,2}(/|[?#]|$)' then
    raise exception 'The new address must be a path on this site, such as /schemes, or an outside https:// address with "outside address" ticked.';
  elsif lower(target) ~ reserved then
    raise exception 'A redirect cannot lead to /admin, /api or /_next.';
  end if;

  if new.status_code is null or new.status_code not in (301, 302, 307, 308) then
    raise exception 'The status code must be 301, 302, 307 or 308.';
  end if;

  -- One check at a time, so two people saving together cannot make a loop between them.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.redirects'));

  select r.* into other from public.redirects r where r.from_path = new.from_path and r.id <> new.id;
  if found then
    raise exception 'There is already a redirect from % (to %).', new.from_path,
      other.to_path || case when other.is_active then '' else ', switched off' end;
  end if;

  if target = new.from_path then
    raise exception 'This redirect leads back to itself.';
  end if;
  if not new.is_active then
    return new;
  end if;

  -- With chains refused, a loop of any length is refused at the step before it closes.
  select r.* into other from public.redirects r where r.is_active and r.id <> new.id and r.from_path = target;
  if found then
    if not other.is_external and app.redirect_key(other.to_path) = new.from_path then
      raise exception 'This would make a loop: % already redirects to %.', other.from_path, other.to_path;
    end if;
    raise exception 'This would make a chain: % already redirects to %. Point this one straight there.', other.from_path, other.to_path;
  end if;
  select r.* into other from public.redirects r
   where r.is_active and r.id <> new.id and not r.is_external and app.redirect_key(r.to_path) = new.from_path
   limit 1;
  if found then
    raise exception 'This would make a chain: % redirects to %. Change that redirect first.', other.from_path, other.to_path;
  end if;
  return new;
end $$;

create trigger redirects_check before insert or update on public.redirects
  for each row execute function app.check_redirect();

-- Bulk import: every row is tried, every refusal is returned as {row, reason},
-- and nothing is kept unless all rows are good. Runs as the caller, so RLS
-- still allows administrators only.
create function public.import_redirects(p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  r record;
  problems jsonb := '[]';
begin
  begin
    for r in select t.value as v, t.ordinality as n from jsonb_array_elements(p_rows) with ordinality t loop
      begin
        insert into public.redirects (from_path, to_path, status_code, is_external, created_by)
        values (r.v ->> 'from_path', r.v ->> 'to_path', (r.v ->> 'status_code')::int,
                coalesce((r.v ->> 'is_external')::boolean, false), auth.uid());
      exception when raise_exception then
        problems := problems || jsonb_build_object('row', r.n, 'reason', sqlerrm);
      end;
    end loop;
    if problems <> '[]' then
      raise exception using errcode = 'TM031', message = 'undo the good rows';
    end if;
  exception when sqlstate 'TM031' then null;
  end;
  return problems;
end $$;

revoke all on function public.import_redirects(jsonb) from public, anon;
grant execute on function public.import_redirects(jsonb) to authenticated;

-- Target keyword ----------------------------------------------------------------

-- Staff only: the public views list their columns, so it never reaches a visitor.
alter table public.article_translations add column target_keyword text check (length(target_keyword) <= 100);
alter table public.page_translations add column target_keyword text check (length(target_keyword) <= 100);
