-- 0034: a signed-in account cannot write through a public view; an editor can add
-- a consent but not change or erase one; scheme links are web addresses. Rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000024a1', 'editor24@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000024a1', 'editor24@example.invalid', 'Editor twenty-four', 'editor', true);
insert into public.media (id, storage_path, mime_type, alt_text)
  values ('00000000-0000-4000-8000-0000000024d1', 'w/1.webp', 'image/webp', '{"en": "Test"}');

do $$ begin
  insert into public.schemes (slug, title, source_url) values ('bad-link', 'Bad link', 'javascript:alert(1)');
  raise exception 'lock-down test failed: a scheme took a link that is not a web address';
exception when check_violation then null;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000024a1', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
set local role authenticated;

do $$
declare n int;
begin
  begin
    update public.organisation_record_public set contacts = '[]';
    raise exception 'lock-down test failed: wrote to the organisation through its public view';
  exception when insufficient_privilege then null;
  end;

  insert into public.media_consents (media_id, who, how, consented_on, scope, reference)
    values ('00000000-0000-4000-8000-0000000024d1', 'P', 'form', current_date, 'site', 'W-1');
  update public.media_consents set withdrawn_at = null where reference = 'W-1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'lock-down test failed: an editor changed a consent record'; end if;
  delete from public.media_consents where reference = 'W-1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'lock-down test failed: an editor erased a consent record'; end if;
end $$;
reset role;

select 'lock down writes: pass' as result;

rollback;
