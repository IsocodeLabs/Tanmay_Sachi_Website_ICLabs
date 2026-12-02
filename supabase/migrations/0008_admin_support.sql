-- 0008 Admin support: two-step sign-in enforced in the database, the
-- organisation record, curated questions, the consent register, media usage,
-- donation refunds and the raised figure, completed-project validation
-- (TDD v2.0 §9; task 1 Part B, Stage 1).

-- Two-step verification is required for both roles (TDD §9.2). A session that
-- has only passed the password step (aal1) is not staff, whatever its row says.
create or replace function app.staff_role() returns public.staff_role
language sql stable security definer set search_path = '' as $$
  select u.role from public.admin_users u
   where u.id = auth.uid() and u.is_active and auth.jwt() ->> 'aal' = 'aal2'
$$;

-- The Foundation's legal identity and contact points. One row. Registration
-- numbers live in `credentials`, which already enforces the certificate rule.
create table public.organisation_record (
  id boolean primary key default true check (id),
  legal_name jsonb,
  legal_form text,
  registered_address jsonb,
  contacts jsonb not null default '[]',
  grievance_officer_id uuid references public.team_members (id),
  updated_by uuid references public.admin_users (id),
  updated_at timestamptz not null default now()
);

-- Home page "People near you are asking": chosen by staff, never derived from visitors.
create table public.curated_questions (
  id uuid primary key default gen_random_uuid(),
  question jsonb not null,
  position int not null default 0,
  is_published boolean not null default false,
  published_at timestamptz,
  created_by uuid references public.admin_users (id),
  updated_by uuid references public.admin_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint question_en_required check (coalesce(length(btrim(question ->> 'en')), 0) > 0)
);

-- Consent register (TDD §9.3): who, how, when, scope, reference, minor/guardian.
create table public.media_consents (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.media (id) on delete cascade,
  who text not null check (length(btrim(who)) > 0),
  how text not null,
  consented_on date not null,
  scope text not null,
  reference text not null check (length(btrim(reference)) > 0),
  is_minor boolean not null default false,
  guardian_name text,
  withdrawn_at timestamptz,
  withdrawn_by uuid references public.admin_users (id),
  created_by uuid references public.admin_users (id),
  created_at timestamptz not null default now(),
  constraint minor_has_guardian check (not is_minor or coalesce(length(btrim(guardian_name)), 0) > 0)
);

-- Commitment 7: an image is "held" only while a consent record on file is not withdrawn,
-- and its reference is copied from that record rather than typed.
create function app.media_consent_from_register() returns trigger
language plpgsql set search_path = '' as $$
declare ref text;
begin
  if new.consent_status = 'held' then
    select c.reference into ref from public.media_consents c
     where c.media_id = new.id and c.withdrawn_at is null
     order by c.created_at desc limit 1;
    if ref is null then
      raise exception 'media % has no consent record on file', new.id;
    end if;
    new.consent_reference := ref;
  end if;
  return new;
end $$;

create trigger media_consent_from_register before insert or update on public.media
  for each row execute function app.media_consent_from_register();

-- Where each image is used, so withdrawal can list the pages it affects.
create table public.media_usages (
  media_id uuid not null references public.media (id) on delete cascade,
  entity_type text not null check (entity_type in ('page', 'article', 'project', 'pillar', 'scheme', 'team_member', 'document', 'credential')),
  entity_id uuid not null,
  slot text not null default '',
  primary key (media_id, entity_type, entity_id, slot)
);

-- Withdrawing consent unpublishes the image in the same transaction and returns
-- the places it was used. Deleting the public files and purging the CDN is the
-- caller's next step (TDD §9.3 step 5).
create function app.withdraw_media_consent(p_media uuid)
returns table (entity_type text, entity_id uuid, slot text)
language plpgsql set search_path = '' as $$
begin
  update public.media_consents c
     set withdrawn_at = now(), withdrawn_by = auth.uid()
   where c.media_id = p_media and c.withdrawn_at is null;
  update public.media m
     set consent_status = 'withdrawn', is_published = false, published_locales = '{}'
   where m.id = p_media;
  if not found then
    raise exception 'media % not found or not editable', p_media;
  end if;
  return query select u.entity_type, u.entity_id, u.slot from public.media_usages u where u.media_id = p_media;
end $$;

-- Donations: offline gifts carry their project directly; refunds are recorded with a note.
alter table public.donations
  add column project_id uuid references public.projects (id),
  add column refunded_amount_paise bigint not null default 0,
  add column refund_note text,
  add constraint refund_within_amount check (refunded_amount_paise between 0 and amount_paise),
  add constraint refund_has_note check (refunded_amount_paise = 0 or coalesce(length(btrim(refund_note)), 0) > 0);

-- Raised figure for a project (TDD §9.5): recorded online gifts plus offline
-- entries, minus refunds. Runs with the caller's rights, so only administrators,
-- who can read donations, see a number.
create function app.project_raised_paise(p_project uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(d.amount_paise - d.refunded_amount_paise), 0)::bigint
    from public.donations d
    left join public.donation_intents i on i.id = d.intent_id
   where d.payment_status <> 'failed'
     and coalesce(d.project_id, i.project_id) = p_project
$$;

-- A completed project is published only with its outcomes, utilisation and shortfall note (TDD §9.4).
alter table public.projects
  add column outcomes jsonb,
  add column utilisation jsonb,
  add column shortfall_note jsonb,
  add constraint completed_is_accounted_for check (
    not (status = 'completed' and is_published)
    or (outcomes is not null and utilisation is not null and shortfall_note is not null));

create trigger organisation_record_touch before update on public.organisation_record
  for each row execute function app.touch_updated_at();
create trigger curated_questions_touch before update on public.curated_questions
  for each row execute function app.touch_updated_at();

select app.secure_table('public.organisation_record', 'staff', 'admin');
select app.secure_table('public.curated_questions', 'staff', 'staff');
select app.secure_table('public.media_consents', 'staff', 'staff');
select app.secure_table('public.media_usages', 'staff', 'staff');

create view public.organisation_record_public with (security_invoker = false) as
  select o.legal_name, o.legal_form, o.registered_address, o.contacts from public.organisation_record o;

create view public.curated_questions_public with (security_invoker = false) as
  select q.id, q.question, q.position from public.curated_questions q where q.is_published;

grant select on public.organisation_record_public, public.curated_questions_public to anon, authenticated;
