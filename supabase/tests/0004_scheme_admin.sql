-- Scheme administration (0010): commitment 6 guard, revisions on every material
-- edit, review-queue approve / dismiss, publish needs provenance and a verifier.
-- Runs as an editor with two-step sign-in, in a transaction; rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000e1', 'editor@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000000e1', 'editor@example.invalid', 'Editor', 'editor', true);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000e1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;

do $$
declare
  v_id uuid;
  v_new uuid;
  v_sig uuid;
  n int;
begin
  -- Commitment 6, English and Hindi.
  begin
    perform public.save_scheme(null, '{"slug": "bad", "title": "Loan", "summary": "You are eligible for this loan."}');
    raise exception 'scheme test failed: eligibility language was saved';
  exception when raise_exception then
    if sqlerrm like 'scheme test failed%' then raise; end if;
  end;
  if not app.has_eligibility_language('आप पात्र हैं') then raise exception 'scheme test failed: Hindi pattern missed'; end if;
  if app.has_eligibility_language('For women who run a small business.') then raise exception 'scheme test failed: false positive'; end if;

  -- Create and edit write revisions; non-material keys are ignored.
  v_id := public.save_scheme(null, '{"slug": "test-loan", "title": "Test loan", "is_published": true}');
  if (select is_published from public.schemes where id = v_id) then raise exception 'scheme test failed: save_scheme published'; end if;
  perform public.save_scheme(v_id, '{"summary": "For small businesses."}');
  perform public.save_scheme(v_id, '{"summary": "For small businesses."}');  -- no change, no revision
  select count(*) into n from public.scheme_revisions where scheme_id = v_id;
  if n <> 2 then raise exception 'scheme test failed: expected 2 revisions, got %', n; end if;
  if not exists (select 1 from public.scheme_revisions where scheme_id = v_id and changed_fields = array['summary']) then
    raise exception 'scheme test failed: edit revision missing';
  end if;

  -- Publishing without provenance and a verifier is refused.
  begin
    update public.schemes set is_published = true where id = v_id;
    raise exception 'scheme test failed: unverified scheme published';
  exception when check_violation then null;
  end;

  -- A tranche change records a revision.
  insert into public.scheme_tranches (scheme_id, position, label, max_paise) values (v_id, 1, '{"en": "Small"}', 5000000);
  if not exists (select 1 from public.scheme_revisions where scheme_id = v_id and changed_fields = array['tranches']) then
    raise exception 'scheme test failed: tranche revision missing';
  end if;

  -- Approve a change signal: applies, verifies, publishes, resolves.
  insert into public.change_signals (scheme_id, kind, detail)
    values (v_id, 'changed', '{"proposed": {"status": "changed", "source_name": "Test portal", "source_url": "https://example.org/s"}}')
    returning id into v_sig;
  perform public.approve_change_signal(v_sig, 'For small businesses run by women.', '', '');
  if not exists (select 1 from public.schemes where id = v_id and is_published and status = 'changed'
                   and verifying_editor = auth.uid() and verified_at is not null and summary like '%women%') then
    raise exception 'scheme test failed: approval did not apply';
  end if;
  if (select status from public.change_signals where id = v_sig) <> 'accepted' then raise exception 'scheme test failed: signal not resolved'; end if;
  if not exists (select 1 from public.scheme_revisions where scheme_id = v_id and source_of_change = 'ingestion' and decision = 'accepted') then
    raise exception 'scheme test failed: approval revision missing';
  end if;
  begin
    perform public.approve_change_signal(v_sig, '', '', '');
    raise exception 'scheme test failed: signal approved twice';
  exception when raise_exception then
    if sqlerrm like 'scheme test failed%' then raise; end if;
  end;

  -- A "new" signal creates the scheme.
  insert into public.change_signals (kind, detail)
    values ('new', '{"proposed": {"slug": "new-grant", "title": "New grant", "source_name": "Portal", "source_url": "https://example.org/n"}}')
    returning id into v_sig;
  v_new := public.approve_change_signal(v_sig, '', 'नया अनुदान', '');
  if not exists (select 1 from public.schemes_public where id = v_new) then raise exception 'scheme test failed: new scheme not public'; end if;
  if not exists (select 1 from public.scheme_translations where scheme_id = v_new and locale = 'hi' and status = 'published') then
    raise exception 'scheme test failed: Hindi not recorded';
  end if;

  -- Dismiss needs a reason and records a rejected revision.
  insert into public.change_signals (scheme_id, kind, detail) values (v_id, 'changed', '{"proposed": {"status": "shut"}}') returning id into v_sig;
  begin
    perform public.dismiss_change_signal(v_sig, ' ');
    raise exception 'scheme test failed: dismissed without a reason';
  exception when raise_exception then
    if sqlerrm like 'scheme test failed%' then raise; end if;
  end;
  perform public.dismiss_change_signal(v_sig, 'Portal page still shows it open');
  if (select status from public.schemes where id = v_id) <> 'changed' then raise exception 'scheme test failed: dismissed change applied'; end if;
  if not exists (select 1 from public.scheme_revisions where scheme_id = v_id and decision = 'rejected') then
    raise exception 'scheme test failed: rejection not recorded';
  end if;

  -- Revisions stay append-only.
  begin
    delete from public.scheme_revisions where scheme_id = v_id;
    raise exception 'scheme test failed: revision deleted';
  exception when others then
    if sqlerrm like 'scheme test failed%' then raise; end if;
  end;
end $$;

rollback;
