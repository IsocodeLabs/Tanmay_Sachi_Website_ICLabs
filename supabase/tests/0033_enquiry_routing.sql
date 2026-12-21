-- Enquiry routing (0043): a new enquiry or callback gets the active person chosen for its type,
-- otherwise no owner; it is saved even if routing breaks. A visitor can neither set nor read an
-- owner, nor read a staff address without the website's secret; only administrators choose.
-- Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000033a1', 'admin33@example.invalid'),
  ('00000000-0000-4000-8000-0000000033e1', 'editor33@example.invalid'),
  ('00000000-0000-4000-8000-0000000033f1', 'former33@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000033a1', 'admin33@example.invalid', 'Admin 33', 'administrator', true),
  ('00000000-0000-4000-8000-0000000033e1', 'editor33@example.invalid', 'Editor 33', 'editor', true),
  ('00000000-0000-4000-8000-0000000033f1', 'former33@example.invalid', 'Former 33', 'editor', false);
insert into app.form_secrets (secret_hash) values (encode(sha256(convert_to('test-secret', 'UTF8')), 'hex'));

-- An administrator chooses; an editor may look but not change.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000033a1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
insert into public.enquiry_routes (enquiry_type, owner_id) values
  ('media', '00000000-0000-4000-8000-0000000033e1'),
  ('grant', '00000000-0000-4000-8000-0000000033f1'),
  ('other', null);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000033e1', true);
do $$
declare n int;
begin
  if (select count(*) from public.enquiry_routes) <> 3 then raise exception 'routing test failed: staff cannot see the routes'; end if;
  update public.enquiry_routes set owner_id = '00000000-0000-4000-8000-0000000033e1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'routing test failed: an editor changed a route'; end if;
  begin
    insert into public.enquiry_routes (enquiry_type) values ('volunteering');
    raise exception 'routing test failed: an editor added a route';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

set local role anon;
do $$
declare
  bad text;
  t text;
begin
  -- Without the website's secret, or with a wrong one: no address.
  foreach bad in array array['', '{"x-form-secret": "wrong"}'] loop
    perform set_config('request.headers', bad, true);
    begin
      perform public.enquiry_notify_email('media');
      raise exception 'routing test failed: a visitor read a staff address';
    exception when insufficient_privilege then null;
    end;
  end loop;

  perform set_config('request.headers', '{"x-form-secret": "test-secret"}', true);
  if public.enquiry_notify_email('media') is distinct from 'editor33@example.invalid' then
    raise exception 'routing test failed: the notice does not go to the chosen person';
  end if;
  foreach t in array array['grant', 'other', 'scheme_help'] loop  -- inactive, nobody chosen, no row
    if public.enquiry_notify_email(t::public.enquiry_type) is not null then
      raise exception 'routing test failed: an address for %', t;
    end if;
    execute format($i$insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version) values ('/en/contact', 'en', %L, 'R33 %s', 't@example.invalid', 'hi', 'test')$i$, t, t);
  end loop;
  insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version)
    values ('/en/contact', 'en', 'media', 'R33 enquiry', 't@example.invalid', 'hi', 'test');
  insert into public.leads (source_page, locale, enquiry_type, name, phone, callback_time, consent_notice_version)
    values ('/en/callback', 'en', 'media', 'R33 callback', '9000000000', 'any', 'test');

  -- Even with the secret, a visitor cannot choose, change or read an owner, or touch the routes.
  foreach bad in array array[
    $i$insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version, assigned_owner) values ('/en/contact', 'en', 'other', 'R33 bad', 't@example.invalid', 'hi', 'test', '00000000-0000-4000-8000-0000000033e1')$i$,
    $i$insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version) values ('/en/contact', 'en', 'media', 'R33 bad', 't@example.invalid', 'hi', 'test') returning assigned_owner$i$,
    $i$update public.leads set assigned_owner = '00000000-0000-4000-8000-0000000033e1'$i$,
    $i$select assigned_owner from public.leads$i$,
    $i$select owner_id from public.enquiry_routes$i$,
    $i$insert into public.enquiry_routes (enquiry_type, owner_id) values ('volunteering', '00000000-0000-4000-8000-0000000033e1')$i$,
    $i$update public.enquiry_routes set owner_id = '00000000-0000-4000-8000-0000000033e1'$i$,
    $i$delete from public.enquiry_routes$i$] loop
    begin
      execute bad;
      raise exception 'routing test failed: a visitor could run: %', bad;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

-- The policy holds by itself: a later grant on the column would still not let a visitor choose.
grant insert (assigned_owner) on public.leads to anon;
set local role anon;
do $$ begin
  insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version, assigned_owner)
    values ('/en/contact', 'en', 'other', 'R33 bad', 't@example.invalid', 'hi', 'test', '00000000-0000-4000-8000-0000000033e1');
  raise exception 'routing test failed: the policy let a visitor choose an owner';
exception when insufficient_privilege then null;
end $$;
reset role;

do $$ begin
  if (select count(*) from public.leads where name like 'R33 %' and enquiry_type = 'media'
         and assigned_owner = '00000000-0000-4000-8000-0000000033e1' and status = 'new') <> 2 then
    raise exception 'routing test failed: the enquiry and the callback did not get their owner';
  end if;
  if (select count(*) from public.leads where name like 'R33 %' and enquiry_type <> 'media' and assigned_owner is null) <> 3 then
    raise exception 'routing test failed: an enquiry with nobody active chosen was not saved without an owner';
  end if;
  if exists (select 1 from public.leads where name = 'R33 bad') then raise exception 'routing test failed: a refused row was kept'; end if;
end $$;

-- Someone who leaves stops receiving: the next enquiry has no owner.
update public.admin_users set is_active = false where id = '00000000-0000-4000-8000-0000000033e1';
insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version)
  values ('/en/contact', 'en', 'media', 'R33 after', 't@example.invalid', 'hi', 'test');
-- Routing broken altogether: the enquiry is still saved.
update public.admin_users set is_active = true where id = '00000000-0000-4000-8000-0000000033e1';
alter table public.enquiry_routes rename to enquiry_routes_gone;
insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version)
  values ('/en/contact', 'en', 'media', 'R33 broken', 't@example.invalid', 'hi', 'test');
do $$ begin
  if (select count(*) from public.leads where name in ('R33 after', 'R33 broken') and assigned_owner is null) <> 2 then
    raise exception 'routing test failed: an enquiry was lost or went to someone who left';
  end if;
end $$;

select 'enquiry routing: pass' as result;

rollback;
