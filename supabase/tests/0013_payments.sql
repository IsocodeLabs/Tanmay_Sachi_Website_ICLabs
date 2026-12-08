-- Razorpay webhook (0022): a good signature creates exactly one donation, a
-- replay creates none, a bad signature is refused, a refund lowers the raised
-- figure, and the thanks page sees only a status. Runs as anon; rolls back.

begin;

-- RFC 4231 test case 2, so the in-database HMAC matches what Razorpay computes.
do $$ begin
  if encode(app.hmac_sha256(convert_to('Jefe', 'UTF8'), convert_to('what do ya want for nothing?', 'UTF8')), 'hex')
     <> '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843' then
    raise exception 'payments test failed: HMAC-SHA256 does not match RFC 4231';
  end if;
end $$;

insert into app.razorpay_webhook_secrets (secret) values ('whsec_test_only');
insert into public.projects (id, slug) values ('00000000-0000-4000-8000-0000000000c1', 'pay-project');
insert into public.donation_intents (id, amount_paise, frequency, project_id, name, email, consent_notice_version, locale)
values ('00000000-0000-4000-8000-0000000000c2', 250000, 'once', '00000000-0000-4000-8000-0000000000c1',
        'T', 't@example.invalid', 'test', 'en');

-- The signer runs as the test's superuser; the webhook call itself runs as anon.
create temp table bodies (name text primary key, body text, sig text);
insert into bodies (name, body) values
  ('captured', '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_T1","order_id":"order_T1","amount":250000,"status":"captured","created_at":1765180800,"notes":{"intent_id":"00000000-0000-4000-8000-0000000000c2"}}}}}'),
  ('charged',  '{"event":"subscription.charged","payload":{"payment":{"entity":{"id":"pay_T1","amount":250000,"notes":[]}},"subscription":{"entity":{"id":"sub_T1","notes":{"intent_id":"00000000-0000-4000-8000-0000000000c2"}}}}}'),
  ('refund',   '{"event":"refund.processed","payload":{"refund":{"entity":{"id":"rfnd_T1","payment_id":"pay_T1","amount":100000}},"payment":{"entity":{"id":"pay_T1","amount":250000}}}}');
update bodies set sig = encode(app.hmac_sha256(convert_to('whsec_test_only', 'UTF8'), convert_to(body, 'UTF8')), 'hex');
grant select on bodies to anon;

set local role anon;

do $$
declare
  b record;
  r text;
begin
  select * into b from bodies where name = 'captured';
  r := public.record_razorpay_event(b.body, 'deadbeef');
  if r <> 'bad_signature' then raise exception 'payments test failed: bad signature gave %', r; end if;
  r := public.record_razorpay_event(b.body || ' ', b.sig);
  if r <> 'bad_signature' then raise exception 'payments test failed: altered body gave %', r; end if;
  if public.donation_status('00000000-0000-4000-8000-0000000000c2') <> 'pending' then
    raise exception 'payments test failed: refused event changed the status';
  end if;

  r := public.record_razorpay_event(b.body, upper(b.sig));
  if r <> 'accepted' then raise exception 'payments test failed: good signature gave %', r; end if;
  r := public.record_razorpay_event(b.body, b.sig);
  if r <> 'replayed' then raise exception 'payments test failed: replay gave %', r; end if;
  -- The same charge seen as subscription.charged must not add a second donation.
  select * into b from bodies where name = 'charged';
  r := public.record_razorpay_event(b.body, b.sig);
  if r <> 'accepted' then raise exception 'payments test failed: subscription.charged gave %', r; end if;

  if public.donation_status('00000000-0000-4000-8000-0000000000c2') <> 'captured' then
    raise exception 'payments test failed: status is not captured';
  end if;
  begin
    perform 1 from public.donations;
    if found then raise exception 'payments test failed: anon read donations'; end if;
  exception when insufficient_privilege then null;
  end;

  select * into b from bodies where name = 'refund';
  r := public.record_razorpay_event(b.body, b.sig);
  if r <> 'accepted' then raise exception 'payments test failed: refund gave %', r; end if;
  r := public.record_razorpay_event(b.body, b.sig);
  if r <> 'replayed' then raise exception 'payments test failed: refund replay gave %', r; end if;
end $$;

reset role;

do $$ begin
  if (select count(*) from public.donations where razorpay_payment_id = 'pay_T1') <> 1 then
    raise exception 'payments test failed: expected exactly one donation';
  end if;
  if app.project_raised_paise('00000000-0000-4000-8000-0000000000c1') <> 150000 then
    raise exception 'payments test failed: raised figure after refund is %', app.project_raised_paise('00000000-0000-4000-8000-0000000000c1');
  end if;
  if (select count(*) from public.razorpay_events) <> 3 then
    raise exception 'payments test failed: expected three recorded events';
  end if;
end $$;

select 'payments webhook: pass' as result;

rollback;
