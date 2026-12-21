-- Staff access matrix (TDD v2.0 §7.5) and the admin-support rules from 0008.
-- Impersonates staff by setting the JWT claims Supabase would send, then
-- switching to the `authenticated` role. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000e1', 'editor@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.invalid'),
  ('00000000-0000-4000-8000-0000000000f1', 'former@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000000e1', 'editor@example.invalid', 'Editor', 'editor', true),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.invalid', 'Admin', 'administrator', true),
  ('00000000-0000-4000-8000-0000000000f1', 'former@example.invalid', 'Former', 'editor', false);

insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version)
  values ('/en/contact', 'en', 'media', 'Visitor', 'v@example.org', 'Hello', 'test');
insert into public.projects (id, slug) values ('00000000-0000-4000-8000-0000000000b1', 'test-project');
insert into public.project_cost_lines (id, project_id, label, unit_cost_paise)
  values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', '{"en": "Kit"}', 100000);
insert into public.giving_tiers (id, project_id, cost_line_id)
  values ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000c1');
insert into public.donations (amount_paise, payment_status, offline_flag, received_at, audit_note, project_id, refunded_amount_paise, refund_note)
  values (500000, 'offline', true, now(), 'Cheque 123', '00000000-0000-4000-8000-0000000000b1', 100000, 'Part refund, donor request');

-- Editor with two-step sign-in -------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000e1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.leads where email = 'v@example.org') <> 1 then raise exception 'access test failed: editor cannot read enquiries'; end if;
  if (select count(*) from public.donations) <> 0 then raise exception 'access test failed: editor can read donations'; end if;
  if (select count(*) from public.newsletter_subscribers) <> 0 then raise exception 'access test failed: editor can read subscribers'; end if;

  update public.credentials set public_note = '{"en": "x"}';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'access test failed: editor changed credentials'; end if;

  begin
    insert into public.site_settings (key, value) values ('x', '1');
    raise exception 'access test failed: editor changed site settings';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.organisation_record (legal_name) values ('{"en": "X"}');
    raise exception 'access test failed: editor changed the organisation record';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.giving_tiers
       set amount_override_paise = 1, override_reason = 'x',
           overridden_by = '00000000-0000-4000-8000-0000000000e1', overridden_at = now();
    raise exception 'access test failed: editor adjusted a giving tier';
  exception when raise_exception then
    if sqlerrm like 'access test failed%' then raise; end if;
  end;
end $$;
reset role;

-- Same editor before two-step verification, and an inactive editor: no access -----------
select set_config('request.jwt.claims', '{"aal": "aal1"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.leads) <> 0 then raise exception 'access test failed: aal1 session reads enquiries'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000f1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.leads) <> 0 then raise exception 'access test failed: inactive staff reads enquiries'; end if;
end $$;
reset role;

-- Administrator --------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.donations where audit_note = 'Cheque 123') <> 1 then raise exception 'access test failed: administrator cannot read donations'; end if;
  if app.project_raised_paise('00000000-0000-4000-8000-0000000000b1') <> 400000 then
    raise exception 'access test failed: raised figure is not gifts minus refunds';
  end if;
  insert into public.organisation_record (legal_name) values ('{"en": "Test"}');
end $$;
reset role;

-- Consent register, refunds, completed projects (as the table owner) ----------------------
insert into public.media (id, storage_path, alt_text) values ('00000000-0000-4000-8000-0000000000aa', 'p/a.jpg', '{"en": "A"}');
do $$ begin
  begin
    update public.media set consent_status = 'held' where id = '00000000-0000-4000-8000-0000000000aa';
    raise exception 'access test failed: consent held without a record';
  exception when raise_exception then
    if sqlerrm like 'access test failed%' then raise; end if;
  end;
  begin
    insert into public.media_consents (media_id, who, how, consented_on, scope, reference, is_minor)
      values ('00000000-0000-4000-8000-0000000000aa', 'Child', 'form', current_date, 'site', 'C-1', true);
    raise exception 'access test failed: minor consent without a guardian';
  exception when check_violation then null;
  end;
  begin
    update public.donations set refunded_amount_paise = 1, refund_note = null;
    raise exception 'access test failed: refund without a note';
  exception when check_violation then null;
  end;
  begin
    update public.projects set status = 'completed', is_published = true where slug = 'test-project';
    raise exception 'access test failed: completed project published without outcomes';
  exception when check_violation then null;
  end;
end $$;

insert into public.media_consents (media_id, who, how, consented_on, scope, reference)
  values ('00000000-0000-4000-8000-0000000000aa', 'Named Person', 'signed form', current_date, 'website', 'CONSENT-7');
update public.media set consent_status = 'held' where id = '00000000-0000-4000-8000-0000000000aa';
update public.projects set hero_media_id = '00000000-0000-4000-8000-0000000000aa' where id = '00000000-0000-4000-8000-0000000000b1';
do $$ begin
  if (select consent_reference from public.media where id = '00000000-0000-4000-8000-0000000000aa') <> 'CONSENT-7' then
    raise exception 'access test failed: consent reference not taken from the register';
  end if;
  if (select count(*) from app.withdraw_media_consent('00000000-0000-4000-8000-0000000000aa')) <> 1 then
    raise exception 'access test failed: withdrawal did not list the affected page';
  end if;
  if (select consent_status from public.media where id = '00000000-0000-4000-8000-0000000000aa') <> 'withdrawn' then
    raise exception 'access test failed: withdrawal did not unpublish';
  end if;
end $$;

select 'staff access matrix and admin rules: pass' as result;

rollback;
