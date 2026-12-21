-- 0039: a receipt keeps the Foundation's details from the day it was issued. The signature is copied
-- only while consent for it is on file; a withdrawal leaves earlier receipts as they are and names them.
begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000029a1', 'admin29@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000029a1', 'admin29@example.invalid', 'Admin', 'administrator', true);
insert into public.media (id, storage_path, mime_type, alt_text)
  values ('00000000-0000-4000-8000-0000000029e1', 'p/29.webp', 'image/webp', '{"en": "Signature"}'),
         ('00000000-0000-4000-8000-0000000029e2', 'p/29b.webp', 'image/webp', '{"en": "Next signature"}');
insert into public.media_consents (media_id, who, how, consented_on, scope, reference)
  values ('00000000-0000-4000-8000-0000000029e1', 'Signatory', 'form', current_date, 'receipts', 'C-29');
update public.media set consent_status = 'held' where id = '00000000-0000-4000-8000-0000000029e1';
insert into public.donations (id, amount_paise, payment_status, offline_flag, received_at, audit_note) values
  ('00000000-0000-4000-8000-000000002901', 100000, 'offline', true, '2026-05-01T10:00:00+05:30', 'Cheque 1'),
  ('00000000-0000-4000-8000-000000002902', 200000, 'offline', true, '2026-06-01T10:00:00+05:30', 'Cheque 2'),
  ('00000000-0000-4000-8000-000000002903', 300000, 'offline', true, '2026-07-01T10:00:00+05:30', 'Cheque 3'),
  ('00000000-0000-4000-8000-000000002904', 400000, 'offline', true, '2026-08-01T10:00:00+05:30', 'Cheque 4');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000029a1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;

-- No organisation record yet: the receipt is still issued, with nothing to print. A sent issuer is ignored.
insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash, issuer) values
  ('00000000-0000-4000-8000-000000002903', 'Early', 300000, '2026-07-01T10:00:00+05:30', 'cash', repeat('3', 64), '{"legal_name": "Forged"}');

insert into public.organisation_record (legal_name, reg_80g_number, reg_80g_valid_to, signatory_name, signature_media_id)
  values ('{"en": "Old name"}', 'URN-OLD', '2027-03-31', 'First Signatory', '00000000-0000-4000-8000-0000000029e1');
insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash) values
  ('00000000-0000-4000-8000-000000002901', 'Before', 100000, '2026-05-01T10:00:00+05:30', 'cash', repeat('1', 64));

update public.organisation_record set legal_name = '{"en": "New name"}', reg_80g_number = 'URN-NEW', signatory_name = 'Second Signatory',
       signature_media_id = '00000000-0000-4000-8000-0000000029e2';
-- The next signature has no consent on file: not copied.
insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash) values
  ('00000000-0000-4000-8000-000000002904', 'No consent', 400000, '2026-08-01T10:00:00+05:30', 'cash', repeat('4', 64));
-- The first one is no longer on the organisation record, but an issued receipt shows it: protected and reported.
do $$
declare used text;
begin
  if (select signature_media_id from public.receipts where donor_name = 'No consent') is not null then
    raise exception 'issuer test failed: a signature without consent was copied';
  end if;
  begin
    delete from public.media where id = '00000000-0000-4000-8000-0000000029e1';
    raise exception 'issuer test failed: a signature in use was deleted';
  exception when foreign_key_violation then null;
  end;
  select string_agg(entity_type, ' ') into used from public.withdraw_media_consent('00000000-0000-4000-8000-0000000029e1');
  if used is distinct from 'issued_receipt' then raise exception 'issuer test failed: withdrawal listed %', used; end if;
end $$;
update public.organisation_record set signature_media_id = '00000000-0000-4000-8000-0000000029e1';
insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash) values
  ('00000000-0000-4000-8000-000000002902', 'After', 200000, '2026-06-01T10:00:00+05:30', 'cash', repeat('2', 64));

do $$
declare b jsonb; a jsonb;
begin
  if (select issuer -> 'legal_name' from public.receipts where donor_name = 'Early') is distinct from 'null'::jsonb then
    raise exception 'issuer test failed: a sent issuer was kept, or a key is missing';
  end if;
  select issuer into b from public.receipts where donor_name = 'Before';
  select issuer into a from public.receipts where donor_name = 'After';
  if b ->> 'legal_name' is distinct from 'Old name' or b ->> 'reg_80g_number' is distinct from 'URN-OLD' or b ->> 'signatory_name' is distinct from 'First Signatory' then
    raise exception 'issuer test failed: an issued receipt changed: %', b;
  end if;
  if b ->> 'signature_media_id' is distinct from '00000000-0000-4000-8000-0000000029e1' then
    raise exception 'issuer test failed: an earlier receipt lost its signature';
  end if;
  if a ->> 'legal_name' is distinct from 'New name' or a ->> 'reg_80g_number' is distinct from 'URN-NEW' then
    raise exception 'issuer test failed: a new receipt has old details: %', a;
  end if;
  if a ->> 'signature_media_id' is not null then
    raise exception 'issuer test failed: a new receipt has a withdrawn signature';
  end if;
  begin
    update public.receipts set issuer = '{}' where donor_name = 'Before';
    raise exception 'issuer test failed: issuer edited';
  exception when raise_exception then
    if sqlerrm like 'issuer test failed%' then raise; end if;
  end;
end $$;
reset role;

-- The donor's copy says the same and never names the signature file.
set local role anon;
do $$
declare r jsonb := public.receipt_by_token(repeat('1', 64));
begin
  if r ->> 'legal_name' is distinct from 'Old name' or r ->> 'reg_80g_valid_to' is distinct from '2027-03-31' or r ->> 'receipt_number' is null then
    raise exception 'issuer test failed: donor copy %', r;
  end if;
  if r ? 'signature_media_id' then raise exception 'issuer test failed: donor copy names the signature file'; end if;
end $$;
reset role;

select 'receipt issuer: pass' as result;

rollback;
