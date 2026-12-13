-- 0030 SEO fields: a canonical override, and the share image's files.
-- The view is replaced with the new columns appended, which keeps its grants.

-- A path on this site, never an address: the origin differs per environment,
-- and a path cannot point a page's canonical at someone else's site.
alter table public.seo_fields
  add column canonical_path text,
  add constraint seo_fields_canonical_own_site check (
    length(canonical_path) <= 300 and canonical_path ~ '^/(en|hi)(/[a-z0-9]+(-[a-z0-9]+)*)*$');

-- The share image shows only while it is published in the page's language and
-- its consent is on file (commitment 7), the same rule as the gallery (0026).
create or replace view public.seo_fields_public with (security_invoker = false) as
  select f.path, f.locale, f.title, f.description, f.noindex, m.public_path as og_image_path,
         f.canonical_path, m.variants as og_image_variants, m.alt_text as og_image_alt
    from public.seo_fields f
    left join public.media m
      on m.id = f.og_media_id and m.is_published and m.consent_status = 'held'
     and f.locale = any (m.published_locales)
     and exists (select 1 from public.media_consents c where c.media_id = m.id and c.withdrawn_at is null);
