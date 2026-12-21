-- 0017: a visitor sees a page-slot image only when it is published with consent
-- held, a related-scheme link only when both ends are published, and none of
-- the base tables. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000a9', 'admin9@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000000a9', 'admin9@example.invalid', 'Admin nine', 'administrator', true);

-- Two images for the hero: the older published one, and a newer unpublished one
-- that must not win. A third, unconsented image is the only one for the about slot.
insert into public.media (id, storage_path, alt_text, art_direction) values
  ('00000000-0000-4000-8000-0000000009a1', 'p/1.webp', '{"en": "Old hero"}', '{"home.hero_image": "eye level"}'),
  ('00000000-0000-4000-8000-0000000009a2', 'p/2.webp', '{"en": "Draft hero"}', '{"home.hero_image": "newer"}'),
  ('00000000-0000-4000-8000-0000000009a3', 'p/3.webp', '{"en": "No consent"}', '{"about.image": "team"}'),
  ('00000000-0000-4000-8000-0000000009a4', 'p/4.webp', '{"en": "Scalar note"}', '"not an object"');
insert into public.media_consents (media_id, who, how, consented_on, scope, reference)
  values ('00000000-0000-4000-8000-0000000009a1', 'P', 'form', current_date, 'site', 'C-1'),
         ('00000000-0000-4000-8000-0000000009a4', 'P', 'form', current_date, 'site', 'C-4');
update public.media set consent_status = 'held', public_path = 'media/x', is_published = true, published_at = now()
 where id in ('00000000-0000-4000-8000-0000000009a1', '00000000-0000-4000-8000-0000000009a4');

-- One published and one draft scheme; one published and one draft pillar and article.
insert into public.schemes (id, slug, title, is_published, verified_at, verifying_editor, source_name, source_url) values
  ('00000000-0000-4000-8000-0000000009b1', 'rel-live', 'Live', true, now(), '00000000-0000-4000-8000-0000000000a9', 'Src', 'https://example.invalid'),
  ('00000000-0000-4000-8000-0000000009b2', 'rel-draft', 'Draft', false, null, null, null, null);
insert into public.pillars (id, slug, is_published) values
  ('00000000-0000-4000-8000-0000000009c1', 'rel-pillar', true),
  ('00000000-0000-4000-8000-0000000009c2', 'rel-pillar-draft', false);
insert into public.articles (id, slug, kind, is_published) values
  ('00000000-0000-4000-8000-0000000009d1', 'rel-article', 'guide', true),
  ('00000000-0000-4000-8000-0000000009d2', 'rel-article-draft', 'guide', false);
insert into public.pillar_schemes (pillar_id, scheme_id) values
  ('00000000-0000-4000-8000-0000000009c1', '00000000-0000-4000-8000-0000000009b1'),
  ('00000000-0000-4000-8000-0000000009c1', '00000000-0000-4000-8000-0000000009b2'),
  ('00000000-0000-4000-8000-0000000009c2', '00000000-0000-4000-8000-0000000009b1');
insert into public.article_schemes (article_id, scheme_id) values
  ('00000000-0000-4000-8000-0000000009d1', '00000000-0000-4000-8000-0000000009b1'),
  ('00000000-0000-4000-8000-0000000009d1', '00000000-0000-4000-8000-0000000009b2'),
  ('00000000-0000-4000-8000-0000000009d2', '00000000-0000-4000-8000-0000000009b1');

set local role anon;
do $$
declare t text;
begin
  if (select count(*) from public.media_slots_public where media_id::text like '00000000-0000-4000-8000-0000000009a_') <> 1
     or (select alt_text ->> 'en' from public.media_slots_public where slot = 'home.hero_image') is distinct from 'Old hero' then
    raise exception 'slots test failed: anon sees an unpublished or unconsented slot image';
  end if;
  if (select count(*) from public.pillar_schemes_public) <> 1
     or (select count(*) from public.article_schemes_public) <> 1
     or exists (select 1 from public.pillar_schemes_public where pillar_id <> '00000000-0000-4000-8000-0000000009c1' or scheme_id <> '00000000-0000-4000-8000-0000000009b1')
     or exists (select 1 from public.article_schemes_public where article_id <> '00000000-0000-4000-8000-0000000009d1' or scheme_id <> '00000000-0000-4000-8000-0000000009b1') then
    raise exception 'related schemes test failed: anon sees a link with an unpublished end';
  end if;
  foreach t in array array['media', 'pillar_schemes', 'article_schemes'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'slots test failed: anon read %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

-- A newer published image takes the slot.
insert into public.media_consents (media_id, who, how, consented_on, scope, reference)
  values ('00000000-0000-4000-8000-0000000009a2', 'P', 'form', current_date, 'site', 'C-2');
update public.media set consent_status = 'held', public_path = 'media/y', is_published = true, published_at = now() + interval '1 minute'
 where id = '00000000-0000-4000-8000-0000000009a2';

set local role anon;
do $$
begin
  if (select alt_text ->> 'en' from public.media_slots_public where slot = 'home.hero_image') is distinct from 'Draft hero' then
    raise exception 'slots test failed: the most recently published image does not take the slot';
  end if;
end $$;
reset role;

select 'slots and related schemes: pass' as result;

rollback;
