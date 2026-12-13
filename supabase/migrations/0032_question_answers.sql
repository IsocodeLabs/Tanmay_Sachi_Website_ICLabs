-- 0032 A short staff-written answer for a curated question, shown on the Ask
-- page and used in its FAQ structured data (Agreement 3.5). The view keeps its
-- columns and grants; the answer is appended.

alter table public.curated_questions
  add column answer jsonb check (answer is null or (jsonb_typeof(answer) = 'object' and coalesce(length(answer ->> 'en'), 0) between 1 and 1000
                                                    and (answer ->> 'hi' is null or length(answer ->> 'hi') between 1 and 1000)));

create or replace view public.curated_questions_public with (security_invoker = false) as
  select q.id, q.question, q.position, c.scheme_count, c.article_count, c.updated_at, q.answer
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
