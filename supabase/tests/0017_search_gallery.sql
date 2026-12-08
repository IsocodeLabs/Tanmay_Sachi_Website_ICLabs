-- 0026: search finds a published women's scheme and a published article by a
-- word, never a draft, an unapproved translation or a general scheme; the
-- gallery shows only published images whose consent is on file. Rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000017a1', 'admin17@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000017a1', 'admin17@example.invalid', 'Admin seventeen', 'administrator', true);

-- Every item mentions "udyamkosh"; only the first scheme and the first article may be found.
insert into public.schemes (id, slug, title, summary, women_relevance, is_published, verified_at, verifying_editor, source_name, source_url) values
  ('00000000-0000-4000-8000-0000000017b1', 's-women', 'Mahila udyamkosh loan', null, 'women_only', true, now(), '00000000-0000-4000-8000-0000000017a1', 'Src', 'https://example.invalid'),
  ('00000000-0000-4000-8000-0000000017b2', 's-general', 'General udyamkosh loan', null, 'general', true, now(), '00000000-0000-4000-8000-0000000017a1', 'Src', 'https://example.invalid'),
  ('00000000-0000-4000-8000-0000000017b3', 's-draft', 'Draft udyamkosh loan', null, 'women_priority', false, null, null, null, null);
insert into public.articles (id, slug, kind, is_published) values
  ('00000000-0000-4000-8000-0000000017c1', 'a-live', 'guide', true),
  ('00000000-0000-4000-8000-0000000017c2', 'a-draft', 'guide', false),
  ('00000000-0000-4000-8000-0000000017c3', 'a-unapproved', 'guide', true);
insert into public.article_translations (article_id, locale, title, body, status, approved_by, approved_at) values
  ('00000000-0000-4000-8000-0000000017c1', 'en', 'Applying', '{"text": "How to apply for udyamkosh"}', 'published', '00000000-0000-4000-8000-0000000017a1', now()),
  ('00000000-0000-4000-8000-0000000017c2', 'en', 'Draft', '{"text": "udyamkosh draft"}', 'published', '00000000-0000-4000-8000-0000000017a1', now()),
  ('00000000-0000-4000-8000-0000000017c3', 'en', 'Unapproved', '{"text": "udyamkosh unapproved"}', 'draft', null, null);

-- Images: one published with consent, one with consent but unpublished, one
-- published whose consent record is then withdrawn behind its back.
insert into public.media (id, storage_path, mime_type, alt_text, variants) values
  ('00000000-0000-4000-8000-0000000017d1', 'g/1.webp', 'image/webp', '{"en": "Shown"}', '{"640": "g/1-640.webp"}'),
  ('00000000-0000-4000-8000-0000000017d2', 'g/2.webp', 'image/webp', '{"en": "Unpublished"}', '{"640": "g/2-640.webp"}'),
  ('00000000-0000-4000-8000-0000000017d3', 'g/3.webp', 'image/webp', '{"en": "Withdrawn"}', '{"640": "g/3-640.webp"}');
insert into public.media_consents (media_id, who, how, consented_on, scope, reference) values
  ('00000000-0000-4000-8000-0000000017d1', 'P', 'form', current_date, 'site', 'G-1'),
  ('00000000-0000-4000-8000-0000000017d2', 'P', 'form', current_date, 'site', 'G-2'),
  ('00000000-0000-4000-8000-0000000017d3', 'P', 'form', current_date, 'site', 'G-3');
update public.media set consent_status = 'held', public_path = 'media/g', is_published = true, published_at = now(), published_locales = '{en}'
 where id in ('00000000-0000-4000-8000-0000000017d1', '00000000-0000-4000-8000-0000000017d3');
update public.media set consent_status = 'held' where id = '00000000-0000-4000-8000-0000000017d2';
update public.media_consents set withdrawn_at = now() where media_id = '00000000-0000-4000-8000-0000000017d3';

set local role anon;
do $$
begin
  if (select array_agg(slug order by slug) from public.search_public
       where search_vector @@ to_tsquery('simple', 'udyamkosh:*')) is distinct from array['a-live', 's-women'] then
    raise exception 'search test failed: wrong items found for "udyamkosh"';
  end if;
  if (select kind from public.search_public where slug = 's-women') is distinct from 'scheme' then
    raise exception 'search test failed: the scheme is not labelled as one';
  end if;
  if (select array_agg(alt_text ->> 'en') from public.media_gallery_public) is distinct from array['Shown'] then
    raise exception 'gallery test failed: anon sees unpublished or unconsented media';
  end if;
end $$;
reset role;

select 'search and gallery: pass' as result;

rollback;
