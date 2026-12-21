-- 0039 A receipt keeps the Foundation's details as they were when it was issued. They were read
-- from the organisation record at each viewing, so renewing 80G or changing the signatory also
-- changed receipts already sent. The signature is copied only while consent for it is on file;
-- receipts issued before a withdrawal keep it. Receipts issued so far get today's details.

create function app.receipt_issuer() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'legal_name', o.legal_name ->> 'en', 'registered_address', o.registered_address ->> 'en',
    'reg_80g_number', o.reg_80g_number, 'reg_80g_valid_from', o.reg_80g_valid_from,
    'reg_80g_valid_to', o.reg_80g_valid_to, 'reg_12a_number', o.reg_12a_number, 'trust_pan', o.trust_pan,
    'signatory_name', o.signatory_name, 'signatory_designation', o.signatory_designation,
    'signature_media_id', case when m.consent_status = 'held' then m.id end)
    from (select 1) one -- every key is there, empty, even without an organisation record
    left join public.organisation_record o on true
    left join public.media m on m.id = o.signature_media_id
$$;
revoke all on function app.receipt_issuer() from public, anon, authenticated;

alter table public.receipts add column issuer jsonb;
update public.receipts set issuer = app.receipt_issuer();
alter table public.receipts alter column issuer set not null;
-- A real reference, so a picture an issued receipt shows cannot be deleted.
alter table public.receipts add column signature_media_id uuid
  generated always as ((issuer ->> 'signature_media_id')::uuid) stored references public.media (id);

-- As in 0036, plus the last line: a withdrawal report must name the receipts that still show a signature.
create or replace view public.media_usages with (security_invoker = true) as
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
  union all select o.signature_media_id, 'receipt_signature', null, '' from public.organisation_record o where o.signature_media_id is not null
  union all select distinct r.signature_media_id, 'issued_receipt', null::uuid, '' from public.receipts r where r.signature_media_id is not null;

-- As in 0033, plus the last line. Whatever a caller sends as issuer is replaced.
create or replace function app.assign_receipt_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare prefix text;
begin
  new.financial_year := app.financial_year(new.received_at);
  insert into app.receipt_counters as c (financial_year, last_serial) values (new.financial_year, 1)
    on conflict (financial_year) do update set last_serial = c.last_serial + 1
    returning c.last_serial into new.serial;
  select o.receipt_prefix into prefix from public.organisation_record o;
  -- lpad cuts longer text, so the width grows past 9999 rather than repeating a number.
  new.receipt_number := coalesce(prefix, 'TMEF') || '/' || new.financial_year || '/'
                        || lpad(new.serial::text, greatest(4, length(new.serial::text)), '0');
  new.issuer := app.receipt_issuer();
  return new;
end $$;

-- As in 0023, plus issuer.
create or replace function app.guard_receipt() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.donation_id, new.financial_year, new.serial, new.receipt_number, new.donor_name, new.donor_address,
      new.donor_email, new.amount_paise, new.received_at, new.mode, new.donation_type, new.created_by, new.created_at, new.issuer)
     is distinct from
     (old.donation_id, old.financial_year, old.serial, old.receipt_number, old.donor_name, old.donor_address,
      old.donor_email, old.amount_paise, old.received_at, old.mode, old.donation_type, old.created_by, old.created_at, old.issuer)
     or (old.voided_at is not null
         and (new.voided_at, new.void_reason, new.voided_by) is distinct from (old.voided_at, old.void_reason, old.voided_by)) then
    raise exception 'A receipt cannot be changed once issued; void it with a reason and issue a new one.';
  end if;
  return new;
end $$;

-- As in 0023, with the details the receipt was issued with. The donor's copy has no signature image.
create or replace function public.receipt_by_token(p_token_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (r.issuer - 'signature_media_id') || jsonb_build_object(
    'receipt_number', r.receipt_number, 'financial_year', r.financial_year,
    'donor_name', r.donor_name, 'donor_address', r.donor_address,
    'amount_paise', r.amount_paise, 'received_at', r.received_at,
    'mode', r.mode, 'donation_type', r.donation_type, 'issued_at', r.created_at, 'voided', r.voided_at is not null)
    from public.receipts r
   where p_token_hash ~ '^[0-9a-f]{64}$' and r.token_hash = p_token_hash
$$;
