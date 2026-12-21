-- Daily refund check (0038): only the background service can record a refund this way; a
-- refund seen by the check and by the webhook, in either order, counts once; partial refunds
-- add up as the webhook adds them; one that is not processed, has no gift here, or may be the
-- one staff typed in changes nothing.
-- Rolls back.

begin;

insert into app.razorpay_webhook_secrets (secret) values ('whsec_test_only');
insert into public.donations (razorpay_payment_id, amount_paise, payment_status, received_at)
values ('pay_R1', 250000, 'captured', now());
-- Refunded by hand before Razorpay was connected: an amount and a note, no refund id.
insert into public.donations (razorpay_payment_id, amount_paise, payment_status, received_at, refunded_amount_paise, refund_note)
values ('pay_R2', 250000, 'captured', now(), 40000, 'typed in');

create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'refund check test failed: %', p_what; end if;
end $$;
create function pg_temp.refund(p_id text, p_amount bigint, p_status text default 'processed', p_payment text default 'pay_R1') returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'entity', 'refund', 'payment_id', p_payment, 'amount', p_amount, 'currency', 'INR', 'status', p_status)
$$;
-- The webhook's body for the same refund, signed as Razorpay signs it.
create temp table hooks (body text, sig text);
insert into hooks (body) values
  ('{"event":"refund.processed","payload":{"refund":{"entity":{"id":"rfnd_R1","payment_id":"pay_R1","amount":100000}},"payment":{"entity":{"id":"pay_R1","amount":250000}}}}'),
  ('{"event":"refund.processed","payload":{"refund":{"entity":{"id":"rfnd_R2","payment_id":"pay_R1","amount":100000}},"payment":{"entity":{"id":"pay_R1","amount":250000}}}}');
update hooks set sig = encode(app.hmac_sha256(convert_to('whsec_test_only', 'UTF8'), convert_to(body, 'UTF8')), 'hex');
grant select on hooks to anon;

-- Visitors and signed-in accounts cannot record a refund without a signature.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);
    begin
      perform public.record_razorpay_refund(pg_temp.refund('rfnd_X', 1));
      raise exception 'refund check test failed: % recorded a refund', r;
    exception when insufficient_privilege then null;
    end;
    begin
      perform app.apply_razorpay_event('{"event":"refund.processed"}'::jsonb);
      raise exception 'refund check test failed: % reached app.apply_razorpay_event', r;
    exception when insufficient_privilege then null;
    end;
    reset role;
  end loop;
end $$;

set local role service_role;
do $$ begin
  perform pg_temp.ok(public.record_razorpay_refund(pg_temp.refund('rfnd_R0', 50000, 'pending')) = 'ignored', 'a pending refund was not ignored');
  perform pg_temp.ok(public.record_razorpay_refund(pg_temp.refund('rfnd_R1', 100000)) = 'accepted', 'a missed refund was not accepted');
  perform pg_temp.ok(public.record_razorpay_refund(pg_temp.refund('rfnd_R1', 100000)) = 'replayed', 'the next check recorded it again');
  perform pg_temp.ok(public.record_razorpay_refund(pg_temp.refund('rfnd_T1', 40000, p_payment => 'pay_R2')) = 'typed_in', 'a refund staff had typed in was not left alone');
  perform pg_temp.ok(public.record_razorpay_refund(pg_temp.refund('rfnd_U1', 40000, p_payment => 'pay_none')) = 'unmatched', 'a refund of an unknown payment was not left alone');
end $$;
reset role;

-- The late webhook for that refund, and a refund the webhook brought first.
set local role anon;
do $$ begin
  perform pg_temp.ok(public.record_razorpay_event((select body from hooks where body like '%rfnd_R1%'), (select sig from hooks where body like '%rfnd_R1%')) = 'replayed',
                     'the webhook counted a refund the check had recorded');
  perform pg_temp.ok(public.record_razorpay_event((select body from hooks where body like '%rfnd_R2%'), (select sig from hooks where body like '%rfnd_R2%')) = 'accepted',
                     'the webhook no longer records refunds');
  perform pg_temp.ok(public.record_razorpay_event((select body from hooks where body like '%rfnd_R2%'), 'deadbeef') = 'bad_signature',
                     'the webhook took a bad signature');
end $$;
reset role;

set local role service_role;
do $$ begin
  perform pg_temp.ok(public.record_razorpay_refund(pg_temp.refund('rfnd_R2', 100000)) = 'replayed', 'the check counted a refund the webhook had recorded');
  perform pg_temp.ok(public.record_razorpay_refund(pg_temp.refund('rfnd_R3', 50000)) = 'accepted', 'the last part was not accepted');
end $$;
reset role;

do $$ begin
  perform pg_temp.ok((select refunded_amount_paise = 250000 and payment_status = 'refunded' from public.donations where razorpay_payment_id = 'pay_R1'),
                     'three partial refunds did not add up to a full refund');
  perform pg_temp.ok((select refunded_amount_paise = 40000 and refund_note = 'typed in' from public.donations where razorpay_payment_id = 'pay_R2'),
                     'a refund staff had typed in was counted twice');
  perform pg_temp.ok((select count(*) = 3 from public.razorpay_events where event = 'refund.processed'), 'expected three refund events');
end $$;

select 'razorpay refund check: pass' as result;

rollback;
