-- 0040: consent records outlive an attempt to delete the picture; staff sign history and
-- checks only as themselves and now; source links are web addresses; details of a gift that
-- was not paid can be deleted. Rolls back.

begin;

delete from public.metrics; -- the upgrade rehearsal runs this on a database that already holds rows
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000030e1', 'editor30@example.invalid'),
  ('00000000-0000-4000-8000-0000000030a1', 'admin30@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000030e1', 'editor30@example.invalid', 'Editor thirty', 'editor', true),
  ('00000000-0000-4000-8000-0000000030a1', 'admin30@example.invalid', 'Admin thirty', 'administrator', true);
insert into public.media (id, storage_path, mime_type, alt_text)
  values ('00000000-0000-4000-8000-0000000030d1', 'thirty/1.webp', 'image/webp', '{"en": "Test"}');
insert into public.media_consents (media_id, who, how, consented_on, scope, reference)
  values ('00000000-0000-4000-8000-0000000030d1', 'P', 'form', current_date, 'site', 'T-1');
insert into public.projects (id, slug) values ('00000000-0000-4000-8000-0000000030b1', 'project-thirty');
insert into public.schemes (id, slug, title, source_name, source_url)
  values ('00000000-0000-4000-8000-0000000030c1', 'scheme-thirty', 'Scheme thirty', 'Ministry', 'https://example.org');
insert into public.donation_intents (id, amount_paise, frequency, name, email, consent_notice_version, locale) values
  ('00000000-0000-4000-8000-0000000030f1', 100, 'once', 'Unpaid', 'unpaid30@example.invalid', 'test', 'en'),
  ('00000000-0000-4000-8000-0000000030f2', 100, 'once', 'Paid', 'paid30@example.invalid', 'test', 'en');
insert into public.razorpay_events (event, entity_id, intent_id) values ('payment.failed', 'pay_thirty', '00000000-0000-4000-8000-0000000030f1');
insert into public.donations (intent_id, razorpay_payment_id, amount_paise, payment_status, received_at)
  values ('00000000-0000-4000-8000-0000000030f2', 'pay_thirty_2', 100, 'captured', now());

-- The background service has no user behind it, so what it sends stands.
insert into public.scheme_revisions (scheme_id, changed_fields, source_of_change, decision, created_at)
  values ('00000000-0000-4000-8000-0000000030c1', '{title}', 'ingestion', 'auto', '2026-01-01');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000030e1', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
set local role authenticated;

do $$
declare
  me constant uuid := '00000000-0000-4000-8000-0000000030e1';
  other constant uuid := '00000000-0000-4000-8000-0000000030a1';
  scheme constant uuid := '00000000-0000-4000-8000-0000000030c1';
  project constant uuid := '00000000-0000-4000-8000-0000000030b1';
begin
  begin
    delete from public.media where id = '00000000-0000-4000-8000-0000000030d1';
    raise exception 'record test failed: an editor erased a consent record by deleting the picture';
  exception when restrict_violation then null;
  end;

  begin
    insert into public.scheme_revisions (scheme_id, changed_fields, source_of_change, reviewer, decision) values (scheme, '{title}', 'editor', other, 'accepted');
    raise exception 'record test failed: a scheme change was signed for someone else';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.scheme_revisions (scheme_id, changed_fields, source_of_change, reviewer, decision, created_at) values (scheme, '{title}', 'editor', me, 'accepted', '2020-01-01');
    raise exception 'record test failed: a scheme change was backdated';
  exception when insufficient_privilege then null;
  end;
  insert into public.scheme_revisions (scheme_id, changed_fields, source_of_change, reviewer, decision) values (scheme, '{title}', 'editor', me, 'accepted');

  begin
    insert into public.project_objective_additions (project_id, body, added_by) values (project, '{"en": "x"}', other);
    raise exception 'record test failed: an objective was added for someone else';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.project_objective_additions (project_id, body, added_by, added_at) values (project, '{"en": "x"}', me, '2020-01-01');
    raise exception 'record test failed: an objective was backdated';
  exception when insufficient_privilege then null;
  end;
  insert into public.project_objective_additions (project_id, body, added_by) values (project, '{"en": "x"}', me);

  update public.schemes set verified_at = now() + interval '10 years', verifying_editor = other where id = scheme;
  if not exists (select 1 from public.schemes where id = scheme and verified_at = now() and verifying_editor = me) then
    raise exception 'record test failed: a scheme check carries another name or date';
  end if;
  insert into public.metrics (key, value, source_name, source_url, verified_at, verified_by)
    values ('districts', 1, 'Register', 'https://example.org', now() + interval '10 years', other);
  if not exists (select 1 from public.metrics where key = 'districts' and verified_at = now() and verified_by = me) then
    raise exception 'record test failed: a figure''s check carries another name or date';
  end if;

  begin
    insert into public.attributions (scheme_id, source_name, source_url, licence, fetched_at) values (scheme, 'n', 'javascript:alert(1)', 'l', now());
    raise exception 'record test failed: an attribution took a link that is not a web address';
  exception when check_violation then null;
  end;
  begin
    update public.metrics set source_url = 'data:text/html,x' where key = 'districts';
    raise exception 'record test failed: a figure took a link that is not a web address';
  exception when check_violation then null;
  end;
end $$;

-- Someone else's earlier check stays as it was when a colleague changes other fields.
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.schemes set verified_at = '2026-01-01' where id = '00000000-0000-4000-8000-0000000030c1';
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000030a1', true);
set local role authenticated;
do $$
declare n int;
begin
  update public.schemes set summary = 'New words' where id = '00000000-0000-4000-8000-0000000030c1';
  if not exists (select 1 from public.schemes where id = '00000000-0000-4000-8000-0000000030c1' and verified_at = '2026-01-01'
                    and verifying_editor = '00000000-0000-4000-8000-0000000030e1') then
    raise exception 'record test failed: an ordinary edit changed who checked the scheme';
  end if;

  -- Deletion on request (administrators): an unpaid gift goes, even after a failed payment; a paid one is kept.
  delete from public.donation_intents where email = 'unpaid30@example.invalid';
  get diagnostics n = row_count;
  if n <> 1 or not exists (select 1 from public.razorpay_events where entity_id = 'pay_thirty' and intent_id is null) then
    raise exception 'record test failed: details of an unpaid gift could not be deleted';
  end if;
  begin
    delete from public.donation_intents where email = 'paid30@example.invalid';
    raise exception 'record test failed: details behind a recorded gift were deleted';
  exception when foreign_key_violation then null;
  end;
end $$;
reset role;

select 'record integrity: pass' as result;

rollback;
