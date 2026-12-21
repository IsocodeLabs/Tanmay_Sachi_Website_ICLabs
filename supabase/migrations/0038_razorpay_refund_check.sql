-- 0038 Daily refund check (the worker's `refunds` command). A refund whose webhook never
-- arrived is recorded by the same steps as the webhook, keyed by Razorpay's refund id
-- (razorpay_events is unique on event and entity id, 0022), so a refund seen by both
-- counts once. The steps after the signature check move unchanged from
-- record_razorpay_event (0022) into app.apply_razorpay_event, which both now call.

create function app.apply_razorpay_event(v jsonb) returns text
language plpgsql set search_path = '' as $$
declare
  v_event text;
  pay jsonb;
  ent jsonb;
  v_intent_text text;
  v_intent uuid;
  v_rows int;
begin
  v_event := v ->> 'event';
  pay := v #> '{payload,payment,entity}';
  ent := case v_event
           when 'refund.processed' then v #> '{payload,refund,entity}'
           when 'subscription.cancelled' then v #> '{payload,subscription,entity}'
           else pay end;
  if v_event not in ('payment.captured', 'payment.failed', 'refund.processed', 'subscription.charged', 'subscription.cancelled')
     or ent ->> 'id' is null then
    return 'ignored';
  end if;

  -- The order (or subscription) carries the intent in its notes. Only an existing intent is linked.
  -- shortcut: the intent comes from the payment's notes, which Checkout can set; record the order→intent pair at order time if attribution ever matters for money.
  v_intent_text := coalesce(pay #>> '{notes,intent_id}', v #>> '{payload,subscription,entity,notes,intent_id}');
  if v_intent_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select i.id into v_intent from public.donation_intents i where i.id = v_intent_text::uuid;
  end if;

  insert into public.razorpay_events (event, entity_id, razorpay_order_id, razorpay_payment_id, intent_id, amount_paise)
  values (v_event, ent ->> 'id', pay ->> 'order_id', coalesce(pay ->> 'id', ent ->> 'payment_id'), v_intent,
          (ent ->> 'amount')::bigint)
  on conflict (event, entity_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 'replayed'; end if;

  -- Razorpay sends payment.captured and subscription.charged for the same monthly charge: one donation by payment id.
  if v_event in ('payment.captured', 'subscription.charged') then
    insert into public.donations (intent_id, razorpay_payment_id, amount_paise, payment_status, received_at)
    values (v_intent, pay ->> 'id', (pay ->> 'amount')::bigint, 'captured',
            coalesce(to_timestamp((pay ->> 'created_at')::bigint), now()))
    on conflict (razorpay_payment_id) do nothing;
  elsif v_event = 'refund.processed' then
    -- The raised figure is amount minus refunded_amount_paise (0008, 0016), so it drops here.
    -- shortcut: a refund that arrives before its payment.captured is recorded as an event only; reconcile from razorpay_events if that is ever seen.
    update public.donations d
       set refunded_amount_paise = least(d.amount_paise, d.refunded_amount_paise + (ent ->> 'amount')::bigint),
           payment_status = case when d.refunded_amount_paise + (ent ->> 'amount')::bigint >= d.amount_paise
                                 then 'refunded' else d.payment_status end,
           refund_note = concat_ws('; ', d.refund_note, 'Razorpay refund ' || (ent ->> 'id'))
     where d.razorpay_payment_id = ent ->> 'payment_id';
  end if;
  -- payment.failed and subscription.cancelled are kept as events only.
  return 'accepted';
end $$;
revoke all on function app.apply_razorpay_event(jsonb) from public, anon, authenticated;

-- Same signature check as 0022; grants are kept by create or replace.
create or replace function public.record_razorpay_event(p_body text, p_signature text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  -- Compare digests of the two hex strings, so the time taken says nothing about how much matched.
  if p_body is null or p_signature is null or not exists (
       select 1 from app.razorpay_webhook_secrets s
        where sha256(convert_to(encode(app.hmac_sha256(convert_to(s.secret, 'UTF8'), convert_to(p_body, 'UTF8')), 'hex'), 'UTF8'))
            = sha256(convert_to(lower(p_signature), 'UTF8'))) then
    return 'bad_signature';
  end if;
  return app.apply_razorpay_event(p_body::jsonb);
end $$;

-- The background service, with one refund as Razorpay's API lists it. Returns 'accepted', 'replayed',
-- 'ignored' (not processed yet: the webhook too acts only on refund.processed), 'unmatched' (no gift
-- has that payment, so there is no figure to lower) or 'typed_in'. Staff may type a refund in until
-- Razorpay is connected, with no refund id. More refunded than the recorded refunds explain means
-- that happened, and this refund may be the typed one, so it is left alone rather than counted twice.
create function public.record_razorpay_refund(p_refund jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_payment text := p_refund ->> 'payment_id';
  v_typed boolean;
begin
  if p_refund ->> 'status' is distinct from 'processed' then return 'ignored'; end if;
  if exists (select 1 from public.razorpay_events e where e.event = 'refund.processed' and e.entity_id = p_refund ->> 'id') then
    return 'replayed';
  end if;
  select d.refunded_amount_paise > coalesce((select sum(e.amount_paise) from public.razorpay_events e
                                              where e.event = 'refund.processed' and e.razorpay_payment_id = v_payment), 0)
    into v_typed from public.donations d where d.razorpay_payment_id = v_payment;
  if v_typed is null then return 'unmatched'; end if;
  if v_typed then return 'typed_in'; end if;
  return app.apply_razorpay_event(jsonb_build_object('event', 'refund.processed',
    'payload', jsonb_build_object('refund', jsonb_build_object('entity', p_refund))));
end $$;
revoke all on function public.record_razorpay_refund(jsonb) from public, anon, authenticated;
grant execute on function public.record_razorpay_refund(jsonb) to service_role;
