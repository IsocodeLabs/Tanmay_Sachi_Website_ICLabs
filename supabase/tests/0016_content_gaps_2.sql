-- 0025: metric keys are the agreed four, article sources keep their shape and
-- show only with a published article, and a curated question counts only its
-- published links. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000016a1', 'admin16@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000016a1', 'admin16@example.invalid', 'Admin sixteen', 'administrator', true);

-- Gap 9.
insert into public.metrics (key) values ('women_supported') on conflict (key) do nothing;
do $$
begin
  insert into public.metrics (key) values ('volunteers');
  raise exception 'metric key test failed: an unknown key was accepted';
exception when check_violation then null;
end $$;

-- Gap 12.
-- updated_at is set here because the touch trigger moves it on any later update.
insert into public.articles (id, slug, kind, is_published, updated_at, sources) values
  ('00000000-0000-4000-8000-0000000016d1', 'src-live', 'guide', true, '2026-08-01',
   '[{"title": "Mudra", "url": "https://www.mudra.org.in", "date": "2026-08-14"}, {"title": "KVIC", "url": "http://kvic.example.invalid"}]'),
  ('00000000-0000-4000-8000-0000000016d2', 'src-draft', 'guide', false, '2026-12-05', '[{"title": "Hidden", "url": "https://example.invalid"}]');
insert into public.article_translations (article_id, locale, title, status, approved_by, approved_at) values
  ('00000000-0000-4000-8000-0000000016d1', 'en', 'Live', 'published', '00000000-0000-4000-8000-0000000016a1', now()),
  ('00000000-0000-4000-8000-0000000016d2', 'en', 'Draft', 'published', '00000000-0000-4000-8000-0000000016a1', now());

do $$
declare bad text;
begin
  foreach bad in array array['{}', '[{"url": "https://x.invalid"}]', '[{"title": "", "url": "https://x.invalid"}]',
                             '[{"title": "No link"}]', '[{"title": "Script", "url": "javascript:alert(1)"}]', '["just text"]'] loop
    begin
      update public.articles set sources = bad::jsonb where id = '00000000-0000-4000-8000-0000000016d1';
      raise exception 'sources test failed: accepted %', bad;
    exception when check_violation then null;
    end;
  end loop;
end $$;

-- Gap 18: one question with a published and a draft scheme, a published and a draft article; a draft question.
insert into public.schemes (id, slug, title, is_published, verified_at, verifying_editor, source_name, source_url, updated_at) values
  ('00000000-0000-4000-8000-0000000016b1', 'cq-live', 'Live', true, now(), '00000000-0000-4000-8000-0000000016a1', 'Src', 'https://example.invalid', '2026-08-28'),
  ('00000000-0000-4000-8000-0000000016b2', 'cq-draft', 'Draft', false, null, null, null, null, '2026-12-01');
insert into public.curated_questions (id, question, is_published) values
  ('00000000-0000-4000-8000-0000000016e1', '{"en": "Can I get a loan?"}', true),
  ('00000000-0000-4000-8000-0000000016e2', '{"en": "Draft question"}', false),
  ('00000000-0000-4000-8000-0000000016e3', '{"en": "Nothing linked"}', true);
insert into public.curated_question_schemes (question_id, scheme_id) values
  ('00000000-0000-4000-8000-0000000016e1', '00000000-0000-4000-8000-0000000016b1'),
  ('00000000-0000-4000-8000-0000000016e1', '00000000-0000-4000-8000-0000000016b2'),
  ('00000000-0000-4000-8000-0000000016e2', '00000000-0000-4000-8000-0000000016b1');
insert into public.curated_question_articles (question_id, article_id) values
  ('00000000-0000-4000-8000-0000000016e1', '00000000-0000-4000-8000-0000000016d1'),
  ('00000000-0000-4000-8000-0000000016e1', '00000000-0000-4000-8000-0000000016d2');

set local role anon;
do $$
declare t text;
begin
  if (select jsonb_array_length(sources) from public.articles_public where slug = 'src-live') <> 2
     or (select sources -> 0 ->> 'date' from public.articles_public where slug = 'src-live') <> '2026-08-14'
     or exists (select 1 from public.articles_public where slug = 'src-draft') then
    raise exception 'sources test failed: anon sees the wrong sources';
  end if;
  if (select count(*) from public.curated_questions_public where id::text like '00000000-0000-4000-8000-0000000016e_') <> 2
     or (select scheme_count from public.curated_questions_public where id = '00000000-0000-4000-8000-0000000016e1') <> 1
     or (select article_count from public.curated_questions_public where id = '00000000-0000-4000-8000-0000000016e1') <> 1
     or (select updated_at::date from public.curated_questions_public where id = '00000000-0000-4000-8000-0000000016e1') <> '2026-08-28'
     or (select scheme_count + article_count from public.curated_questions_public where id = '00000000-0000-4000-8000-0000000016e3') <> 0
     or (select updated_at from public.curated_questions_public where id = '00000000-0000-4000-8000-0000000016e3') is not null then
    raise exception 'curated question test failed: counts or date include an unpublished end';
  end if;
  foreach t in array array['curated_question_schemes', 'curated_question_articles'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'curated question test failed: anon read %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

rollback;
