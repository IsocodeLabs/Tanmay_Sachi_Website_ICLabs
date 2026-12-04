-- 0017 Content gaps 1 and 6: page-slot images and related schemes.

-- Gap 1: the media editor's art direction note names the slot an image is for
-- ({"home.hero_image": "note", ...}, see admin media/slots.ts). A visitor sees,
-- per slot, the most recently published image with consent held; the notes
-- themselves stay staff-only. The case guards a non-object value.
create view public.media_slots_public with (security_invoker = false) as
  select distinct on (s.slot)
         s.slot, m.variants, m.width, m.height, m.alt_text, m.published_locales
    from public.media m
   cross join lateral jsonb_object_keys(
           case when jsonb_typeof(m.art_direction) = 'object' then m.art_direction end) as s (slot)
   where m.is_published and m.consent_status = 'held'
   order by s.slot, m.published_at desc nulls last;

-- Gap 6: schemes shown beside a pillar or an article, in the order staff chose.
create table public.pillar_schemes (
  pillar_id uuid not null references public.pillars (id) on delete cascade,
  scheme_id uuid not null references public.schemes (id) on delete cascade,
  position int not null default 0,
  primary key (pillar_id, scheme_id)
);

create table public.article_schemes (
  article_id uuid not null references public.articles (id) on delete cascade,
  scheme_id uuid not null references public.schemes (id) on delete cascade,
  position int not null default 0,
  primary key (article_id, scheme_id)
);

select app.secure_table('public.pillar_schemes', 'staff', 'staff');
select app.secure_table('public.article_schemes', 'staff', 'staff');

-- A link is public only while both ends are published.
create view public.pillar_schemes_public with (security_invoker = false) as
  select l.pillar_id, l.scheme_id, l.position
    from public.pillar_schemes l
    join public.pillars p on p.id = l.pillar_id and p.is_published
    join public.schemes s on s.id = l.scheme_id and s.is_published;

create view public.article_schemes_public with (security_invoker = false) as
  select l.article_id, l.scheme_id, l.position
    from public.article_schemes l
    join public.articles a on a.id = l.article_id and a.is_published
    join public.schemes s on s.id = l.scheme_id and s.is_published;

grant select on public.media_slots_public, public.pillar_schemes_public, public.article_schemes_public
  to anon, authenticated;
