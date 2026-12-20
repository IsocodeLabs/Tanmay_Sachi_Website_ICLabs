-- 0033 Receipt numbers in the Foundation's format: TMEF/2026-27/0001.
-- Only new receipts change; an issued number never does (0023).

alter table public.organisation_record alter column receipt_prefix set default 'TMEF';
update public.organisation_record set receipt_prefix = 'TMEF' where receipt_prefix = 'TSF';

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
  return new;
end $$;
