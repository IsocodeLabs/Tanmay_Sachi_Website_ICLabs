-- 0026 Site search and the photo gallery.
--
-- Built on the existing *_public views, so the published, approved-translation
-- and consent rules stay in one place. public.search_documents (0006) is never
-- filled by anything, so search reads this view instead.

-- One row per published item and published translation. Schemes follow the
-- public lists' women-first rule: only women_only and women_priority are found.
-- 'simple' config: no stemming, which treats Hindi and English alike.
-- shortcut: the vector is computed per query (no index), fine for hundreds of items; materialise into search_documents with a GIN index if search slows.
create view public.search_public with (security_invoker = false) as
  with docs as (
    select 'scheme'::text as kind, s.id, s.slug, 'en'::text as locale,
           coalesce(en.title, s.title) as title, coalesce(en.summary, s.summary) as summary, en.body
      from public.schemes_public s
      left join public.scheme_translations_public en on en.scheme_id = s.id and en.locale = 'en'
     where s.women_relevance in ('women_only', 'women_priority')
    union all
    select 'scheme', s.id, s.slug, t.locale::text, t.title, t.summary, t.body
      from public.schemes_public s
      join public.scheme_translations_public t on t.scheme_id = s.id and t.locale <> 'en'
     where s.women_relevance in ('women_only', 'women_priority')
    union all
    select 'article', a.id, a.slug, a.locale::text, a.title, a.summary, a.body from public.articles_public a
    union all
    select 'project', p.id, p.slug, p.locale::text, p.title, p.summary, p.body from public.projects_public p
  )
  select d.kind, d.id, d.slug, d.locale, d.title, d.summary,
         setweight(to_tsvector('simple', d.title), 'A')
           || setweight(to_tsvector('simple', coalesce(d.summary, '') || ' ' || coalesce(d.body ->> 'text', '')), 'B')
           as search_vector
    from docs d;

-- Published images whose consent is held and has not been withdrawn.
create view public.media_gallery_public with (security_invoker = false) as
  select m.id, m.variants, m.width, m.height, m.alt_text, m.caption, m.published_locales, m.published_at
    from public.media m
   where m.is_published and m.consent_status = 'held'
     and m.mime_type like 'image/%' and m.variants <> '{}'::jsonb
     and exists (select 1 from public.media_consents c where c.media_id = m.id and c.withdrawn_at is null);

grant select on public.search_public, public.media_gallery_public to anon, authenticated;
