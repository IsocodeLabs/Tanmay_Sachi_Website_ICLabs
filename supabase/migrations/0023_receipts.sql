-- 0023 80G receipts, Form 10BD export and Form 10BE certificates (WP3).
--
-- Receipt settings live on the one-row organisation record (administrators
-- edit, staff read; the public view lists its own columns, so none of these
-- reach visitors). Receipt numbers are gap-free per Indian financial year
-- (April to March): a counter row per year is incremented in the same
-- statement that inserts the receipt, so a failed insert rolls the number back
-- and two inserts at once queue on the counter row. Receipts are never deleted
-- or edited; a mistake is voided with a reason and its number stays used.
-- No donor PAN is stored anywhere (no KMS yet).

alter table public.organisation_record
  add column reg_80g_number text check (length(reg_80g_number) <= 50),
  add column reg_80g_valid_from date,
  add column reg_80g_valid_to date,
  add column reg_12a_number text check (length(reg_12a_number) <= 50),
  -- The Foundation's own PAN, printed on every receipt. Not a donor's.
  add column trust_pan text check (trust_pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  add column signatory_name text check (length(signatory_name) <= 200),
  add column signatory_designation text check (length(signatory_designation) <= 200),
  add column signature_media_id uuid references public.media (id),
  add column receipt_prefix text not null default 'TSF' check (receipt_prefix ~ '^[A-Z0-9]{1,10}$'),
  add constraint reg_80g_validity check (reg_80g_valid_to is null or reg_80g_valid_from is null
                                         or reg_80g_valid_to >= reg_80g_valid_from);

-- "2026-27" for any moment from 1 April 2026 to 31 March 2027, on the India calendar day.
create function app.financial_year(p timestamptz) returns text
language sql immutable set search_path = '' as $$
  select y || '-' || lpad(((y + 1) % 100)::text, 2, '0')
    from (select extract(year from d)::int - case when extract(month from d) < 4 then 1 else 0 end as y
            from (select (p at time zone 'Asia/Kolkata')::date as d) a) b
$$;

create table app.receipt_counters (
  financial_year text primary key,
  last_serial int not null check (last_serial > 0)
);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations (id),
  financial_year text not null,
  serial int not null,
  receipt_number text not null unique,
  -- What the receipt says, copied at issue so a later edit elsewhere cannot change a receipt.
  donor_name text not null check (length(btrim(donor_name)) between 1 and 200),
  donor_address text check (length(donor_address) <= 1000),
  donor_email text check (length(donor_email) <= 320 and donor_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  amount_paise bigint not null check (amount_paise > 0),
  received_at timestamptz not null,
  -- Form 10BD codes.
  mode text not null check (mode in ('cash', 'kind', 'electronic', 'others')),
  donation_type text not null default 'others' check (donation_type in ('corpus', 'specific_grant', 'others')),
  -- SHA-256 of the donor's link token; the token itself is never stored.
  token_hash text not null unique,
  voided_at timestamptz,
  void_reason text,
  voided_by uuid references public.admin_users (id),
  created_by uuid references public.admin_users (id),
  created_at timestamptz not null default now(),
  unique (financial_year, serial),
  constraint void_has_reason check ((voided_at is null) = (void_reason is null)
                                    and (void_reason is null or length(btrim(void_reason)) > 0))
);
-- One live receipt per donation; a voided one can be reissued under a new number.
create unique index receipts_one_live on public.receipts (donation_id) where voided_at is null;

-- Security definer: the counter is out of every caller's reach except through here.
create function app.assign_receipt_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare prefix text;
begin
  new.financial_year := app.financial_year(new.received_at);
  insert into app.receipt_counters as c (financial_year, last_serial) values (new.financial_year, 1)
    on conflict (financial_year) do update set last_serial = c.last_serial + 1
    returning c.last_serial into new.serial;
  select o.receipt_prefix into prefix from public.organisation_record o;
  new.receipt_number := coalesce(prefix, 'TSF') || '/' || new.financial_year || '/' || lpad(new.serial::text, 6, '0');
  return new;
end $$;

-- Only the donor link may be replaced (a resend), and a receipt voided once.
create function app.guard_receipt() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.donation_id, new.financial_year, new.serial, new.receipt_number, new.donor_name, new.donor_address,
      new.donor_email, new.amount_paise, new.received_at, new.mode, new.donation_type, new.created_by, new.created_at)
     is distinct from
     (old.donation_id, old.financial_year, old.serial, old.receipt_number, old.donor_name, old.donor_address,
      old.donor_email, old.amount_paise, old.received_at, old.mode, old.donation_type, old.created_by, old.created_at)
     or (old.voided_at is not null
         and (new.voided_at, new.void_reason, new.voided_by) is distinct from (old.voided_at, old.void_reason, old.voided_by)) then
    raise exception 'A receipt cannot be changed once issued; void it with a reason and issue a new one.';
  end if;
  return new;
end $$;

create trigger receipts_number before insert on public.receipts
  for each row execute function app.assign_receipt_number();
create trigger receipts_guard before update on public.receipts
  for each row execute function app.guard_receipt();
create trigger receipts_no_delete before delete on public.receipts
  for each row execute function app.forbid_mutation();

-- The Form 10BD acknowledgement for a year; Form 10BE certificates are made from it.
create table public.form_10bd_filings (
  financial_year text primary key check (financial_year ~ '^\d{4}-\d{2}$'),
  acknowledgement_number text not null check (length(btrim(acknowledgement_number)) between 1 and 100),
  filed_on date not null,
  updated_by uuid references public.admin_users (id),
  updated_at timestamptz not null default now()
);
create trigger form_10bd_filings_touch before update on public.form_10bd_filings
  for each row execute function app.touch_updated_at();

select app.secure_table('public.receipts', 'admin', 'admin');
select app.secure_table('public.form_10bd_filings', 'admin', 'admin');
alter table app.receipt_counters enable row level security; -- no policies: only the trigger above writes it

revoke all on function app.financial_year(timestamptz), app.assign_receipt_number(), app.guard_receipt() from public, anon;

-- The donor's copy, by link token hash: this receipt and the details printed on
-- it, nothing else. Voided receipts are returned so the page can say so.
create function public.receipt_by_token(p_token_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'receipt_number', r.receipt_number, 'financial_year', r.financial_year,
    'donor_name', r.donor_name, 'donor_address', r.donor_address,
    'amount_paise', r.amount_paise, 'received_at', r.received_at,
    'mode', r.mode, 'donation_type', r.donation_type, 'issued_at', r.created_at, 'voided', r.voided_at is not null,
    'legal_name', o.legal_name ->> 'en', 'registered_address', o.registered_address ->> 'en',
    'reg_80g_number', o.reg_80g_number, 'reg_80g_valid_from', o.reg_80g_valid_from,
    'reg_80g_valid_to', o.reg_80g_valid_to, 'reg_12a_number', o.reg_12a_number, 'trust_pan', o.trust_pan,
    'signatory_name', o.signatory_name, 'signatory_designation', o.signatory_designation)
    from public.receipts r left join public.organisation_record o on true
   where p_token_hash ~ '^[0-9a-f]{64}$' and r.token_hash = p_token_hash
$$;

revoke all on function public.receipt_by_token(text) from public;
grant execute on function public.receipt_by_token(text) to anon, authenticated;
