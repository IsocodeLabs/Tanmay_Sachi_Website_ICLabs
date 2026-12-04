-- 0016: the content-gap columns refuse bad values, the raised figure reaches
-- visitors only as a total and only when a project opts in, and the visitor
-- still cannot read the base tables. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000a8', 'admin8@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000000a8', 'admin8@example.invalid', 'Admin eight', 'administrator', true);

insert into public.projects (id, slug, is_published, published_at)
  values ('00000000-0000-4000-8000-0000000000f8', 'gap-test', true, now());
insert into public.project_translations (project_id, locale, title, status, approved_by, approved_at)
  values ('00000000-0000-4000-8000-0000000000f8', 'en', 'Gap test', 'published', '00000000-0000-4000-8000-0000000000a8', now());

-- 10,000 recorded, 1,000 of it refunded, and a failed 50,000 that must not count: 9,000 raised.
insert into public.donations (amount_paise, payment_status, offline_flag, audit_note, received_at, project_id, refunded_amount_paise, refund_note)
  values (1000000, 'offline', true, 'cheque', now(), '00000000-0000-4000-8000-0000000000f8', 100000, 'part refund'),
         (5000000, 'failed', true, 'bounced', now(), '00000000-0000-4000-8000-0000000000f8', 0, null);

do $$
begin
  begin
    update public.projects set participants = -1 where id = '00000000-0000-4000-8000-0000000000f8';
    raise exception 'content gaps test failed: negative participants accepted';
  exception when check_violation then null;
  end;
  begin
    update public.projects set measures = '{"en": "not a list"}' where id = '00000000-0000-4000-8000-0000000000f8';
    raise exception 'content gaps test failed: measures accepted a non-array';
  exception when check_violation then null;
  end;
  begin
    insert into public.pillars (slug, measures) values ('gap-test', '"text"');
    raise exception 'content gaps test failed: pillar measures accepted a non-array';
  exception when check_violation then null;
  end;
  begin
    insert into public.documents (kind, title) values ('tax_return', '{"en": "X"}');
    raise exception 'content gaps test failed: unknown document kind accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.articles (slug, kind) values ('gap-test', 'opinion');
    raise exception 'content gaps test failed: unknown article kind accepted';
  exception when check_violation then null;
  end;

  -- The new kinds and the new credential key are accepted.
  insert into public.documents (kind, title) values ('utilisation_statement', '{"en": "U"}'), ('income_tax_filing', '{"en": "T"}');
  insert into public.articles (slug, kind) values ('gap-method', 'method_note'), ('gap-data', 'data_note');
  if not exists (select 1 from public.credentials where key = 'ngo_darpan' and not is_granted) then
    raise exception 'content gaps test failed: ngo_darpan is not seeded as not held';
  end if;
end $$;

-- As the visitor: no raised figure until the project opts in.
set local role anon;
do $$
begin
  if (select raised_paise from public.projects_public where slug = 'gap-test') is not null then
    raise exception 'content gaps test failed: raised figure shown without opt-in';
  end if;
end $$;
reset role;

update public.projects set show_raised = true where id = '00000000-0000-4000-8000-0000000000f8';

set local role anon;
do $$
declare t text;
begin
  if (select raised_paise from public.projects_public where slug = 'gap-test') is distinct from 900000 then
    raise exception 'content gaps test failed: opted-in raised figure is not the net total';
  end if;
  foreach t in array array['projects', 'pillars', 'articles', 'article_translations', 'organisation_record',
                           'documents', 'unproven_claims', 'donations'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'content gaps test failed: anon read %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

select 'content gaps: pass' as result;

rollback;
