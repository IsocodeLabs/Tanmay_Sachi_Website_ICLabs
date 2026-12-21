-- 0045: visitors read a project's plan only in a language that is published, the
-- rebuilt view still hides drafts, keeps the raised figure behind its opt-in and
-- stays read-only, and a profile document follows the documents' rules.
-- Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000035a1', 'admin35@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000035a1', 'admin35@example.invalid', 'Admin thirty-five', 'administrator', true);

insert into public.projects (id, slug, is_published, published_at) values
  ('00000000-0000-4000-8000-0000000035b1', 'plan-live', true, now()),
  ('00000000-0000-4000-8000-0000000035b2', 'plan-draft', false, null);
insert into public.project_translations (project_id, locale, title, plan, status, approved_by, approved_at) values
  ('00000000-0000-4000-8000-0000000035b1', 'en', 'Live', '{"text": "Live plan"}', 'published', '00000000-0000-4000-8000-0000000035a1', now()),
  ('00000000-0000-4000-8000-0000000035b1', 'hi', 'Live (hi)', '{"text": "Draft Hindi plan"}', 'draft', null, null),
  ('00000000-0000-4000-8000-0000000035b2', 'en', 'Draft', '{"text": "Draft plan"}', 'published', '00000000-0000-4000-8000-0000000035a1', now());

insert into public.documents (id, kind, title, file_path, is_published) values
  ('00000000-0000-4000-8000-0000000035c1', 'organisation_profile', '{"en": "Profile"}', '00000000-0000-4000-8000-0000000035c1.pdf', true),
  ('00000000-0000-4000-8000-0000000035c2', 'organisation_profile', '{"en": "Next profile"}', '00000000-0000-4000-8000-0000000035c2.pdf', false);

do $$
begin
  begin
    insert into public.documents (kind, title, is_published) values ('organisation_profile', '{"en": "No file"}', true);
    raise exception 'project plan test failed: a profile was published without a PDF';
  exception when check_violation then null;
  end;
  begin
    insert into public.documents (kind, title) values ('organization_profile', '{"en": "X"}');
    raise exception 'project plan test failed: unknown document kind accepted';
  exception when check_violation then null;
  end;
end $$;

set local role anon;
do $$
begin
  if (select array_agg(plan ->> 'text') from public.projects_public where slug like 'plan-%') is distinct from array['Live plan'] then
    raise exception 'project plan test failed: visitors do not see exactly the published plan';
  end if;
  if (select raised_paise from public.projects_public where slug = 'plan-live') is not null then
    raise exception 'project plan test failed: raised figure shown without opt-in';
  end if;
  if (select array_agg(title ->> 'en') from public.documents_public where kind = 'organisation_profile') is distinct from array['Profile'] then
    raise exception 'project plan test failed: visitors do not see exactly the published profile';
  end if;
  begin
    perform plan from public.project_translations limit 1;
    raise exception 'project plan test failed: anon read project_translations';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.projects_public set slug = 'changed' where slug = 'plan-live';
    raise exception 'project plan test failed: anon changed a project through the view';
  exception when insufficient_privilege or object_not_in_prerequisite_state then null;
  end;
end $$;
reset role;

-- Rebuilding the view changed none of its rights.
do $$
begin
  if not has_table_privilege('authenticated', 'public.projects_public', 'select')
     or not has_table_privilege('service_role', 'public.projects_public', 'select')
     or has_table_privilege('authenticated', 'public.projects_public', 'update') then
    raise exception 'project plan test failed: the rights on projects_public changed';
  end if;
end $$;

select 'project plan: pass' as result;

rollback;
