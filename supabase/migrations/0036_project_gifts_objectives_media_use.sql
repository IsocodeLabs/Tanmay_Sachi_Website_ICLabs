-- 0036 Gifts for a project, objectives that stay closed, and where a picture is used.
-- Changes no existing row.

-- The table media_usages is replaced by a view at the end. Stop first if something did fill it.
do $$ begin
  if exists (select 1 from public.media_usages) then
    raise exception 'media_usages holds rows, though no code writes them; look at them before running 0036';
  end if;
end $$;

-- Gifts for a project ---------------------------------------------------------

-- The Give page may name a project, and only one visitors can see.
alter policy donation_intents_visitor_insert on public.donation_intents
  with check (public.from_website()
              and (donation_intents.project_id is null
                   or exists (select 1 from public.projects_public p where p.id = donation_intents.project_id)));

-- A gift paid online carries the project of its intent, so the donations list and
-- the raised figure agree. Set here, not in the webhook function, so no path can miss it.
create function app.donation_project_from_intent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.project_id is null and new.intent_id is not null then
    new.project_id := (select i.project_id from public.donation_intents i where i.id = new.intent_id);
  end if;
  return new;
end $$;

create trigger donations_project_from_intent before insert on public.donations
  for each row execute function app.donation_project_from_intent();

-- Commitment 2: objectives stay closed after a withdrawal -----------------------

-- Publishing locks every open objective (0003), so one added while the project was
-- withdrawn would have become an original objective when it was published again.
create or replace function app.forbid_objective_after_publish() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.projects p
              where p.id = new.project_id and (p.is_published or p.published_at is not null))
     or exists (select 1 from public.project_objectives o
                 where o.project_id = new.project_id and o.locked_at is not null) then
    raise exception 'This project has been published, so its objectives are closed, even while it is withdrawn. Record the change as a dated addition.';
  end if;
  return new;
end $$;

-- Moving an open objective from another project is the same as adding one.
create or replace trigger project_objectives_closed_after_publish
  before insert or update of project_id on public.project_objectives
  for each row execute function app.forbid_objective_after_publish();

-- Pictures ----------------------------------------------------------------------

-- A pillar's own hero image is the slot "pillar.image:<slug>", under the same
-- published and consent rules as every slot. media_id lets media_usages (below)
-- say which picture fills a slot.
create or replace view public.media_slots_public with (security_invoker = false) as
  (select distinct on (s.slot)
          s.slot, m.variants, m.width, m.height, m.alt_text, m.published_locales, m.id as media_id
     from public.media m
    cross join lateral jsonb_object_keys(
            case when jsonb_typeof(m.art_direction) = 'object' then m.art_direction end) as s (slot)
    where m.is_published and m.consent_status = 'held'
    order by s.slot, m.published_at desc nulls last)
  union all
  select 'pillar.image:' || p.slug, m.variants, m.width, m.height, m.alt_text, m.published_locales, m.id
    from public.pillars p
    join public.media m on m.id = p.hero_media_id and m.is_published and m.consent_status = 'held'
   where p.is_published;

-- Where a picture is used was a table that nothing ever filled, so a consent
-- withdrawal could report "nowhere" for a picture on the site. It is now read from
-- the places themselves: what shows today (slots, gallery) and every record that
-- points at the picture. tests/0026 fails if a new reference to media is left out.
drop table public.media_usages;

create view public.media_usages with (security_invoker = true) as
  select s.media_id, 'slot'::text as entity_type, null::uuid as entity_id, s.slot
    from public.media_slots_public s where s.slot not like 'pillar.image:%'
  union all select g.id, 'gallery', null, '' from public.media_gallery_public g
  union all select p.hero_media_id, 'pillar', p.id, p.slug from public.pillars p where p.hero_media_id is not null
  union all select p.hero_media_id, 'project', p.id, p.slug from public.projects p where p.hero_media_id is not null
  union all select a.hero_media_id, 'article', a.id, a.slug from public.articles a where a.hero_media_id is not null
  union all select t.photo_media_id, 'team_member', t.id, t.name from public.team_members t where t.photo_media_id is not null
  union all select d.media_id, 'document', d.id, d.title ->> 'en' from public.documents d where d.media_id is not null
  union all select c.certificate_media_id, 'credential', null, c.key::text from public.credentials c where c.certificate_media_id is not null
  union all select f.og_media_id, 'share_image', f.id, '/' || f.locale || f.path from public.seo_fields f where f.og_media_id is not null
  union all select o.signature_media_id, 'receipt_signature', null, '' from public.organisation_record o where o.signature_media_id is not null;

-- Staff only, and read-only (see 0034).
revoke all on public.media_usages from anon, authenticated;
grant select on public.media_usages to authenticated;

-- Same as 0015, but the places are listed first: the updates take the picture off the site.
create or replace function app.withdraw_media_consent(p_media uuid)
returns table (entity_type text, entity_id uuid, slot text)
language plpgsql set search_path = '' as $$
begin
  if not coalesce(app.is_admin(), false) then
    raise exception 'Only an administrator can withdraw consent.' using errcode = '42501';
  end if;
  return query select u.entity_type, u.entity_id, u.slot from public.media_usages u where u.media_id = p_media;
  update public.media_consents c
     set withdrawn_at = now(), withdrawn_by = auth.uid()
   where c.media_id = p_media and c.withdrawn_at is null;
  update public.media m
     set consent_status = 'withdrawn', is_published = false, published_locales = '{}'
   where m.id = p_media;
  if not found then
    raise exception 'media % not found or not editable', p_media;
  end if;
end $$;
