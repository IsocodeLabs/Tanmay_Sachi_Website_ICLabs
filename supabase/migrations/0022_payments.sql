-- 0022 Online donations through Razorpay Checkout (WP2).
-- The web app has only the public key, so the webhook's signature is checked
-- here, by a security-definer function that holds the webhook secret in an
-- `app.` table nobody else can read (the app.form_secrets pattern of 0018).
-- Every accepted event is kept once; a payment writes exactly one donation.
-- shortcut: the webhook secret is a plain table row; move it to Supabase Vault before go-live.

-- The Give form names its intent itself, so the order and the thanks page can refer to it
-- (the public key may add an intent but never read one back).
grant insert (id) on public.donation_intents to anon;

-- More than one row may exist while a secret is rotated.
create table app.razorpay_webhook_secrets (
  secret text primary key check (length(secret) >= 8),
  created_at timestamptz not null default now()
);
revoke all on app.razorpay_webhook_secrets from public, anon, authenticated;

-- HMAC-SHA256 (RFC 2104) on the built-in sha256(), so no extension is needed.
create function app.hmac_sha256(p_key bytea, p_msg bytea) returns bytea
language plpgsql immutable set search_path = '' as $$
declare
  k bytea := p_key;
  ipad bytea;
  opad bytea;
begin
  if length(k) > 64 then k := sha256(k); end if;
  k := k || decode(repeat('00', 64 - length(k)), 'hex');
  ipad := k;
  opad := k;
  for i in 0..63 loop
    ipad := set_byte(ipad, i, get_byte(k, i) # 54);
    opad := set_byte(opad, i, get_byte(k, i) # 92);
  end loop;
  return sha256(opad || sha256(ipad || p_msg));
end $$;
revoke all on function app.hmac_sha256(bytea, bytea) from public;

-- One row per Razorpay event and entity: a replayed webhook finds its row and changes nothing.
create table public.razorpay_events (
  id uuid primary key default gen_random_uuid(),
  event text not null,
  entity_id text not null,
  razorpay_order_id text,
  razorpay_payment_id text,
  intent_id uuid references public.donation_intents (id),
  amount_paise bigint,
  received_at timestamptz not null default now(),
  unique (event, entity_id)
);
create index razorpay_events_intent on public.razorpay_events (intent_id);
create index donations_intent on public.donations (intent_id);
select app.secure_table('public.razorpay_events', 'admin', 'none');

-- Called by the webhook route with the raw body and X-Razorpay-Signature.
-- Returns 'accepted', 'replayed', 'ignored' (an event we do not act on) or 'bad_signature'.
create function public.record_razorpay_event(p_body text, p_signature text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb;
  v_event text;
  pay jsonb;
  ent jsonb;
  v_intent_text text;
  v_intent uuid;
  v_rows int;
begin
  -- Compare digests of the two hex strings, so the time taken says nothing about how much matched.
  if p_body is null or p_signature is null or not exists (
       select 1 from app.razorpay_webhook_secrets s
        where sha256(convert_to(encode(app.hmac_sha256(convert_to(s.secret, 'UTF8'), convert_to(p_body, 'UTF8')), 'hex'), 'UTF8'))
            = sha256(convert_to(lower(p_signature), 'UTF8'))) then
    return 'bad_signature';
  end if;

  v := p_body::jsonb;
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
revoke all on function public.record_razorpay_event(text, text) from public;
grant execute on function public.record_razorpay_event(text, text) to anon, authenticated;

-- The thanks page: only the status of one intent, never its details. An unknown intent reads 'pending'.
create function public.donation_status(p_intent uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select d.payment_status from public.donations d where d.intent_id = p_intent order by d.received_at desc limit 1),
    (select 'failed' from public.razorpay_events e where e.intent_id = p_intent and e.event = 'payment.failed' limit 1),
    'pending')
$$;
revoke all on function public.donation_status(uuid) from public;
grant execute on function public.donation_status(uuid) to anon, authenticated;
