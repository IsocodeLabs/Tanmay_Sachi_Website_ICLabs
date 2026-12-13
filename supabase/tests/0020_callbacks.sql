-- Callback requests (0029): saved only through the website, always with a phone
-- number and a known time; an ordinary enquiry still needs a message; visitors
-- cannot read callbacks back and staff can. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000020a1', 'editor20@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000020a1', 'editor20@example.invalid', 'Editor twenty', 'editor', true);
insert into app.form_secrets (secret_hash) values (encode(sha256(convert_to('test-secret', 'UTF8')), 'hex'));

set local role anon;
do $$
declare
  bad text;
  ok constant text := $i$insert into public.leads (source_page, locale, enquiry_type, name, phone, callback_time, consent_notice_version) values ('/en/callback', 'en', 'scheme_help', 'T', '9000000000', 'morning', 'test')$i$;
begin
  perform set_config('request.headers', '', true);
  begin
    execute ok;
    raise exception 'callback test failed: saved without the form secret';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.headers', '{"x-form-secret": "test-secret"}', true);
  execute ok;

  foreach bad in array array[
    -- No message and not a callback.
    $i$insert into public.leads (source_page, locale, enquiry_type, name, email, consent_notice_version) values ('/en/contact', 'en', 'other', 'T', 't@example.invalid', 'test')$i$,
    -- A callback with an email but no phone, then a blank phone.
    $i$insert into public.leads (source_page, locale, enquiry_type, name, email, callback_time, consent_notice_version) values ('/en/callback', 'en', 'other', 'T', 't@example.invalid', 'any', 'test')$i$,
    $i$insert into public.leads (source_page, locale, enquiry_type, name, phone, callback_time, consent_notice_version) values ('/en/callback', 'en', 'other', 'T', '  ', 'any', 'test')$i$,
    -- A time the form does not offer.
    $i$insert into public.leads (source_page, locale, enquiry_type, name, phone, callback_time, consent_notice_version) values ('/en/callback', 'en', 'other', 'T', '9000000000', 'midnight', 'test')$i$] loop
    begin
      execute bad;
      raise exception 'callback test failed: accepted %', bad;
    exception when check_violation then null;
    end;
  end loop;

  begin
    perform 1 from public.leads;
    raise exception 'callback test failed: anon read leads';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000020a1', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.leads where callback_time = 'morning' and message is null and status = 'new') <> 1 then
    raise exception 'callback test failed: staff cannot see the callback';
  end if;
end $$;
reset role;
select 'callbacks: pass' as result;

rollback;
