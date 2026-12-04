-- 0016 Content gaps: columns the Approved Design shows that the schema had no
-- place for (content map gaps 3, 4, 5, 7, 10, 11, 13, 14, 15, 16; 17 needs no
-- column, contacts are jsonb). Views are replaced with the new columns appended,
-- which keeps their existing grants.

-- Gap 14: NGO Darpan ID is a credential like the others ("not held" in seed.sql).
alter type public.credential_key add value if not exists 'ngo_darpan';

-- Gap 3, 4, 5: project facts, the visitor raised-figure opt-in, "what we measure".
-- Bilingual text is {"en": ..., "hi": ...}; measures is an array of those.
alter table public.projects
  add column state text,
  add column district text,
  add column community jsonb,
  add column participants int check (participants >= 0),
  add column start_date date,
  add column delivery_partner text,
  add column measures jsonb not null default '[]' check (jsonb_typeof(measures) = 'array'),
  add column show_raised boolean not null default false;

alter table public.pillars
  add column measures jsonb not null default '[]' check (jsonb_typeof(measures) = 'array');

-- Gap 10: per-language, so they publish with the rest of the translation.
alter table public.article_translations
  add column topic text,
  add column side_note text;

-- Gap 11.
alter table public.articles drop constraint articles_kind_check;
alter table public.articles add constraint articles_kind_check
  check (kind in ('guide', 'research', 'field_note', 'method_note', 'data_note'));

-- Gap 13.
alter table public.organisation_record
  add column track_record jsonb,
  add column states_of_operation text[] not null default '{}';

-- Gap 15.
alter table public.documents drop constraint documents_kind_check;
alter table public.documents add constraint documents_kind_check
  check (kind in ('annual_report', 'audited_accounts', 'policy', 'registration', 'other',
                  'utilisation_statement', 'income_tax_filing'));

-- Gap 16.
alter table public.unproven_claims add column expected_by date;

-- Views: same columns as before, new ones at the end --------------------------

create or replace view public.pillars_public with (security_invoker = false) as
  select p.id, p.slug, p.status, p.position, t.locale, t.title, t.spine, t.summary, t.body,
         p.measures
    from public.pillars p
    join public.pillar_translations t on t.pillar_id = p.id and t.status = 'published'
   where p.is_published;

-- Gap 4: the raised figure is the same sum as app.project_raised_paise (0008),
-- inlined because that function runs with the visitor's rights. Only the total,
-- and only for a project whose staff chose to show it.
create or replace view public.projects_public with (security_invoker = false) as
  select p.id, p.slug, pl.slug as pillar_slug, p.status, p.progress_percent, p.location, p.is_featured,
         p.published_at, t.locale, t.title, t.summary, t.body, t.unknowns,
         p.state, p.district, p.community, p.participants, p.start_date, p.delivery_partner, p.measures,
         p.outcomes, p.utilisation, p.shortfall_note,
         case when p.show_raised then (
           select coalesce(sum(d.amount_paise - d.refunded_amount_paise), 0)::bigint
             from public.donations d
             left join public.donation_intents i on i.id = d.intent_id
            where d.payment_status <> 'failed'
              and coalesce(d.project_id, i.project_id) = p.id) end as raised_paise
    from public.projects p
    join public.project_translations t on t.project_id = p.id and t.status = 'published'
    left join public.pillars pl on pl.id = p.pillar_id and pl.is_published
   where p.is_published;

create or replace view public.articles_public with (security_invoker = false) as
  select a.id, a.slug, a.kind, a.read_minutes, a.related_article_ids, a.published_at,
         t.locale, t.title, t.summary, t.body, t.toc, t.sources,
         t.topic, t.side_note, a.updated_at
    from public.articles a
    join public.article_translations t on t.article_id = a.id and t.status = 'published'
   where a.is_published;

create or replace view public.organisation_record_public with (security_invoker = false) as
  select o.legal_name, o.legal_form, o.registered_address, o.contacts,
         o.track_record, o.states_of_operation
    from public.organisation_record o;

create or replace view public.unproven_claims_public with (security_invoker = false) as
  select u.id, u.claim, u.why, u.position, u.expected_by from public.unproven_claims u where u.is_published;
