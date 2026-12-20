-- Receipts (0023): consecutive numbers per Indian financial year that restart
-- in a new year, no duplicates when several are assigned at once, voiding keeps
-- the number, receipts cannot be edited or deleted, and only administrators
-- read them. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000014e1', 'editor14@example.invalid'),
  ('00000000-0000-4000-8000-0000000014a1', 'admin14@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000014e1', 'editor14@example.invalid', 'Editor', 'editor', true),
  ('00000000-0000-4000-8000-0000000014a1', 'admin14@example.invalid', 'Admin', 'administrator', true);

insert into public.donations (id, amount_paise, payment_status, offline_flag, received_at, audit_note) values
  ('00000000-0000-4000-8000-000000001401', 100000, 'offline', true, '2026-05-01T10:00:00+05:30', 'Cheque 1'),
  ('00000000-0000-4000-8000-000000001402', 200000, 'offline', true, '2026-06-01T10:00:00+05:30', 'Cheque 2'),
  ('00000000-0000-4000-8000-000000001403', 300000, 'offline', true, '2026-07-01T10:00:00+05:30', 'Cheque 3'),
  ('00000000-0000-4000-8000-000000001404', 400000, 'offline', true, '2027-03-31T23:30:00+05:30', 'Cheque 4'),
  -- 1 April 00:30 IST is still 31 March in UTC: the India day decides.
  ('00000000-0000-4000-8000-000000001405', 500000, 'offline', true, '2027-04-01T00:30:00+05:30', 'Cheque 5');

do $$
begin
  if app.financial_year('2026-04-01T00:00:00+05:30') <> '2026-27'
     or app.financial_year('2026-03-31T23:59:00+05:30') <> '2025-26'
     or app.financial_year('2099-12-31T12:00:00Z') <> '2099-00' then
    raise exception 'receipts test failed: financial_year';
  end if;
end $$;

-- As the administrator --------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000014a1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;

insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash)
  select d.id, 'Donor ' || d.audit_note, d.amount_paise, d.received_at, 'electronic', md5(d.id::text) || md5(d.audit_note)
    from public.donations d where d.id in ('00000000-0000-4000-8000-000000001401', '00000000-0000-4000-8000-000000001402');

do $$
declare nums text[];
begin
  -- Two assigned in one statement: consecutive, no duplicate.
  select array_agg(receipt_number order by serial) into nums from public.receipts;
  if nums <> array['TMEF/2026-27/0001', 'TMEF/2026-27/0002'] then
    raise exception 'receipts test failed: first numbers %', nums;
  end if;

  -- Void keeps the number; the donation can be reissued under the next number.
  update public.receipts set voided_at = now(), void_reason = 'Name misspelt', voided_by = auth.uid()
   where donation_id = '00000000-0000-4000-8000-000000001402';
  insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash)
    values ('00000000-0000-4000-8000-000000001402', 'Donor Two', 200000, '2026-06-01T10:00:00+05:30', 'electronic', repeat('a', 64));
  -- A second live receipt for the same donation is refused, and its number is not used up.
  begin
    insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash)
      values ('00000000-0000-4000-8000-000000001402', 'Again', 200000, '2026-06-01T10:00:00+05:30', 'electronic', repeat('b', 64));
    raise exception 'receipts test failed: two live receipts for one donation';
  exception when unique_violation then null;
  end;
  insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash) values
    ('00000000-0000-4000-8000-000000001403', 'Donor Three', 300000, '2026-07-01T10:00:00+05:30', 'cash', repeat('c', 64)),
    ('00000000-0000-4000-8000-000000001404', 'Donor Four', 400000, '2027-03-31T23:30:00+05:30', 'kind', repeat('d', 64)),
    ('00000000-0000-4000-8000-000000001405', 'Donor Five', 500000, '2027-04-01T00:30:00+05:30', 'others', repeat('e', 64));

  select array_agg(receipt_number || case when voided_at is null then '' else ' void' end order by financial_year, serial) into nums
    from public.receipts;
  if nums <> array['TMEF/2026-27/0001', 'TMEF/2026-27/0002 void', 'TMEF/2026-27/0003', 'TMEF/2026-27/0004',
                   'TMEF/2026-27/0005', 'TMEF/2027-28/0001'] then
    raise exception 'receipts test failed: numbering %', nums;
  end if;

  -- Issued receipts are fixed: no edit, no un-void, no delete.
  begin
    update public.receipts set amount_paise = 1 where serial = 1 and financial_year = '2026-27';
    raise exception 'receipts test failed: amount edited';
  exception when raise_exception then
    if sqlerrm like 'receipts test failed%' then raise; end if;
  end;
  begin
    update public.receipts set voided_at = null, void_reason = null, voided_by = null where void_reason is not null;
    raise exception 'receipts test failed: receipt un-voided';
  exception when raise_exception then
    if sqlerrm like 'receipts test failed%' then raise; end if;
  end;
  begin
    delete from public.receipts where serial = 1;
    raise exception 'receipts test failed: receipt deleted';
  exception when raise_exception then
    if sqlerrm like 'receipts test failed%' then raise; end if;
  end;
  -- Replacing the donor link is allowed (a resend).
  update public.receipts set token_hash = repeat('f', 64) where token_hash = repeat('c', 64);

  -- The counter itself is out of reach.
  begin
    update app.receipt_counters set last_serial = 0;
    raise exception 'receipts test failed: counter writable';
  exception when insufficient_privilege then null;
  end;
end $$;

-- As an editor: nothing ------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000014e1', true);
do $$
begin
  if (select count(*) from public.receipts) <> 0 then raise exception 'receipts test failed: editor reads receipts'; end if;
  begin
    insert into public.form_10bd_filings (financial_year, acknowledgement_number, filed_on) values ('2026-27', 'X', '2027-05-01');
    raise exception 'receipts test failed: editor filed 10BD';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The number widens past 9999 instead of being cut to four digits ------------
reset role;
update app.receipt_counters set last_serial = 9999 where financial_year = '2027-28';
insert into public.donations (id, amount_paise, payment_status, offline_flag, received_at, audit_note) values
  ('00000000-0000-4000-8000-000000001406', 600000, 'offline', true, '2027-05-01T10:00:00+05:30', 'Cheque 6');
insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash) values
  ('00000000-0000-4000-8000-000000001406', 'Donor Six', 600000, '2027-05-01T10:00:00+05:30', 'cash', repeat('9', 64));
do $$
begin
  if not exists (select 1 from public.receipts where receipt_number = 'TMEF/2027-28/10000') then
    raise exception 'receipts test failed: number 10000 %', (select receipt_number from public.receipts where donor_name = 'Donor Six');
  end if;
end $$;

-- As a visitor: only their own receipt, by its link ---------------------------
reset role;
set local role anon;
do $$
declare r jsonb;
begin
  begin
    perform 1 from public.receipts;
    raise exception 'receipts test failed: visitor reads receipts';
  exception when insufficient_privilege then null;
  end;
  r := public.receipt_by_token(repeat('d', 64));
  if r ->> 'receipt_number' <> 'TMEF/2026-27/0005' or r ? 'donor_email' or r ? 'token_hash' then
    raise exception 'receipts test failed: donor copy %', r;
  end if;
  if public.receipt_by_token('d') is not null or public.receipt_by_token(repeat('c', 64)) is not null then
    raise exception 'receipts test failed: stale or malformed token accepted';
  end if;
end $$;

rollback;
