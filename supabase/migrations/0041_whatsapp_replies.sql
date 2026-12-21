-- 0041 WhatsApp delivery reports and STOP replies (agreement 3.6). Changes no row.
-- Meta calls /api/whatsapp/webhook. The web app has only the public key, so as for
-- Razorpay (0022) the signature is checked here, against a secret nobody else can read:
-- the Meta app's App Secret. While the table is empty every call is refused.
-- Nothing a person writes is stored, and that they read a message is kept only as "delivered".

-- More than one row may exist while a secret is rotated.
create table app.whatsapp_webhook_secrets (
  secret text primary key check (length(secret) >= 8),
  created_at timestamptz not null default now()
);
revoke all on app.whatsapp_webhook_secrets from public, anon, authenticated;

-- 'accepted' says the provider took the message, 'delivered' that it reached the phone.
alter table public.outbox
  drop constraint outbox_status_check,
  add constraint outbox_status_check check (status in ('pending', 'sending', 'accepted', 'delivered', 'failed', 'skipped'));
create index outbox_provider_message on public.outbox (provider_message_id);

-- Called by the webhook route with the raw body and X-Hub-Signature-256. One call may carry
-- many reports and messages; anything else in it is dropped. Returns 'accepted', 'early'
-- (send it again), 'malformed' or 'bad_signature'.
create function public.record_whatsapp_event(p_body text, p_signature text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb;
  v_early boolean;
begin
  -- As in 0022: compare digests, so the time taken says nothing about how much matched.
  if p_body is null or p_signature is null or not exists (
       select 1 from app.whatsapp_webhook_secrets s
        where sha256(convert_to('sha256=' || encode(app.hmac_sha256(convert_to(s.secret, 'UTF8'), convert_to(p_body, 'UTF8')), 'hex'), 'UTF8'))
            = sha256(convert_to(lower(p_signature), 'UTF8'))) then
    return 'bad_signature';
  end if;
  begin
    v := p_body::jsonb;
  exception when others then
    return 'malformed';
  end;

  -- The worker notes Meta's message id just after Meta answers, and a report can overtake it.
  -- So while a send is under way an unknown id is asked for again; at other times it is a
  -- sign-up confirmation, which has no outbox row.
  v_early := exists (select 1 from public.outbox o
                      where o.channel = 'whatsapp' and o.status = 'sending' and o.claimed_at > now() - interval '2 minutes')
         and exists (select 1 from jsonb_path_query(v, '$.entry[*].changes[*].value.statuses[*]') s
                      where s ->> 'status' in ('delivered', 'read', 'failed')
                        and not exists (select 1 from public.outbox o where o.provider_message_id = s ->> 'id'));

  -- Reports come in any order and more than once, so a row only moves up: accepted, failed,
  -- delivered. Meta may send 'read' without 'delivered'; 'sent' adds nothing to 'accepted'.
  update public.outbox o
     set status = case when r.arrived then 'delivered' else 'failed' end,
         last_error = case when not r.arrived then 'WhatsApp error ' || coalesce(r.code, 'unknown') end
    from (select s ->> 'id' as id, bool_or(s ->> 'status' <> 'failed') as arrived,
                 max(substring(s #>> '{errors,0,code}' from '^\d{1,9}$')) as code
            from jsonb_path_query(v, '$.entry[*].changes[*].value.statuses[*]') s
           where s ->> 'status' in ('delivered', 'read', 'failed')
           group by 1) r
   where o.channel = 'whatsapp' and o.provider_message_id = r.id
     and (o.status = 'accepted' or (o.status = 'failed' and r.arrived));

  -- A message that is only a stop word, typed or from a template's reply button. The Hindi is
  -- the approved wording of the website's Unsubscribe button and page. START does nothing:
  -- signing up needs the double opt-in.
  -- shortcut: Meta leaves the number out for a WhatsApp username it no longer links to one, so that STOP is not recognised; keep Meta's user id with the subscription if usernames become common. The stop link still works.
  perform public.unsubscribe_alerts(a.unsubscribe_token_hash)
     from jsonb_path_query(v, '$.entry[*].changes[*].value.messages[*]') m
     join public.alert_subscriptions a on a.address = '+' || regexp_replace(m ->> 'from', '\D', '', 'g')
    where coalesce(m #>> '{text,body}', m #>> '{button,text}')
          ~* '^[\s."''“”‘’*!]*(stop|unsubscribe|बंद करें|सब्सक्रिप्शन बंद करें)[\s."''“”‘’*!।]*$'
      -- Meta may repeat a STOP days later, when the person has signed up again or has a new link to confirm.
      -- The minute allows for the two clocks.
      and coalesce(greatest(a.confirmed_at - interval '1 minute', a.unsubscribed_at)
                   < case when m ->> 'timestamp' ~ '^\d{1,11}$' then to_timestamp((m ->> 'timestamp')::bigint) end, true);

  return case when v_early then 'early' else 'accepted' end;
end $$;
revoke all on function public.record_whatsapp_event(text, text) from public;
grant execute on function public.record_whatsapp_event(text, text) to anon, authenticated, service_role;
