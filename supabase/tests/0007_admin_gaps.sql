-- 0015: only an administrator withdraws media consent or deletes an enquiry.
-- Runs as staff with two-step sign-in, in a transaction; rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a7', 'admin7@example.invalid'),
  ('00000000-0000-4000-8000-0000000000e7', 'editor7@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000000a7', 'admin7@example.invalid', 'Admin seven', 'administrator', true),
  ('00000000-0000-4000-8000-0000000000e7', 'editor7@example.invalid', 'Editor seven', 'editor', true);

insert into public.leads (id, source_page, locale, enquiry_type, name, email, message, consent_notice_version)
  values ('00000000-0000-4000-8000-0000000000c7', '/en/contact', 'en', 'media', 'Visitor', 'v@example.org', 'Delete me', 'test');
insert into public.media (id, storage_path, alt_text) values ('00000000-0000-4000-8000-0000000000b7', 'p/b.jpg', '{"en": "B"}');
insert into public.media_consents (media_id, who, how, consented_on, scope, reference)
  values ('00000000-0000-4000-8000-0000000000b7', 'Named Person', 'signed form', current_date, 'website', 'CONSENT-8');
update public.media set consent_status = 'held' where id = '00000000-0000-4000-8000-0000000000b7';

-- Editor: refused, nothing changes.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000e7', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
do $$
declare n int;
begin
  begin
    perform public.withdraw_media_consent('00000000-0000-4000-8000-0000000000b7');
    raise exception 'gaps test failed: editor withdrew consent';
  exception when insufficient_privilege then null;
  end;
  if (select consent_status from public.media where id = '00000000-0000-4000-8000-0000000000b7') <> 'held' then
    raise exception 'gaps test failed: consent changed after a refused withdrawal';
  end if;

  delete from public.leads where id = '00000000-0000-4000-8000-0000000000c7';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'gaps test failed: editor deleted an enquiry'; end if;
end $$;
reset role;

-- Administrator: allowed.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a7', true);
set local role authenticated;
do $$
declare n int;
begin
  perform public.withdraw_media_consent('00000000-0000-4000-8000-0000000000b7');
  if (select consent_status from public.media where id = '00000000-0000-4000-8000-0000000000b7') <> 'withdrawn' then
    raise exception 'gaps test failed: administrator could not withdraw consent';
  end if;

  delete from public.leads where id = '00000000-0000-4000-8000-0000000000c7';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'gaps test failed: administrator could not delete an enquiry'; end if;
end $$;
reset role;

select 'administrator-only withdrawal and enquiry deletion: pass' as result;

rollback;
