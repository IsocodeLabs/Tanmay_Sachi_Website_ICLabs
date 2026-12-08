-- 0025 Content gaps 9, 12 and 18: fixed metric keys, article sources, and what
-- each curated question links to. Views are replaced with the new columns
-- appended (or the same name and type), which keeps their existing grants.

-- Gap 9: the four figures the home page shows.
-- shortcut: these are the proposed keys; the Foundation must still OK them, then change the list here and in the admin.
alter table public.metrics add constraint metrics_key_check
  check (key in ('women_supported', 'people_trained', 'districts', 'projects_completed'));

-- Gap 12: sources are one list per article, not per language: [{"title", "url", "date"?}].
-- The contents list needs no column; it is built from the body's headings.
alter table public.articles
  add column sources jsonb not null default '[]',
  add constraint articles_sources_shape check (
    jsonb_typeof(sources) = 'array'
    and not jsonb_path_exists(sources, '$[*] ? (!(exists(@.title ? (@.type() == "string" && @ != ""))
                                                && exists(@.url ? (@ starts with "https://" || @ starts with "http://"))))')
  );

-- Same column name and type as before; the article's own list replaces the unused per-language one.
create or replace view public.articles_public with (security_invoker = false) as
  select a.id, a.slug, a.kind, a.read_minutes, a.related_article_ids, a.published_at,
         t.locale, t.title, t.summary, t.body, t.toc, a.sources,
         t.topic, t.side_note, a.updated_at
    from public.articles a
    join public.article_translations t on t.article_id = a.id and t.status = 'published'
   where a.is_published;

-- Gap 18: the schemes and articles that answer a curated question, chosen by staff.
create table public.curated_question_schemes (
  question_id uuid not null references public.curated_questions (id) on delete cascade,
  scheme_id uuid not null references public.schemes (id) on delete cascade,
  primary key (question_id, scheme_id)
);

create table public.curated_question_articles (
  question_id uuid not null references public.curated_questions (id) on delete cascade,
  article_id uuid not null references public.articles (id) on delete cascade,
  primary key (question_id, article_id)
);

select app.secure_table('public.curated_question_schemes', 'staff', 'staff');
select app.secure_table('public.curated_question_articles', 'staff', 'staff');

-- Counts and the latest change cover published ends only, as everywhere else.
create or replace view public.curated_questions_public with (security_invoker = false) as
  select q.id, q.question, q.position, c.scheme_count, c.article_count, c.updated_at
    from public.curated_questions q
   cross join lateral (
     select (select count(*) from public.curated_question_schemes l
               join public.schemes s on s.id = l.scheme_id and s.is_published
              where l.question_id = q.id)::int as scheme_count,
            (select count(*) from public.curated_question_articles l
               join public.articles a on a.id = l.article_id and a.is_published
              where l.question_id = q.id)::int as article_count,
            (select max(x.updated_at) from (
               select s.updated_at from public.curated_question_schemes l
                 join public.schemes s on s.id = l.scheme_id and s.is_published
                where l.question_id = q.id
               union all
               select a.updated_at from public.curated_question_articles l
                 join public.articles a on a.id = l.article_id and a.is_published
                where l.question_id = q.id) x) as updated_at
   ) c
   where q.is_published;
