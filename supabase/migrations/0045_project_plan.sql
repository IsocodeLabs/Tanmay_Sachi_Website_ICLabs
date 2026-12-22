-- 0045 What a project will do, and a document kind for the organisation's profile.
-- Changes no existing row.

-- "What we will do" on a project's page. Per language, so it publishes with the
-- rest of the translation; {"text": ...} like body and unknowns beside it.
alter table public.project_translations add column plan jsonb;

-- Same as 0016 with the new column at the end, which keeps the view's grants and
-- the views and policies that read it.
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
              and coalesce(d.project_id, i.project_id) = p.id) end as raised_paise,
         t.plan
    from public.projects p
    join public.project_translations t on t.project_id = p.id and t.status = 'published'
    left join public.pillars pl on pl.id = p.pillar_id and pl.is_published
   where p.is_published;

-- The one-page profile the Partner page links to is a document of its own kind,
-- so it is found by what staff chose and stays out of the financial reports.
alter table public.documents drop constraint documents_kind_check;
alter table public.documents add constraint documents_kind_check
  check (kind in ('annual_report', 'audited_accounts', 'policy', 'registration', 'other',
                  'utilisation_statement', 'income_tax_filing', 'organisation_profile'));
