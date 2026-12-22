-- WhatsApp delivery reports and STOP replies (0041): only a call signed with the App
-- Secret does anything; reports may come twice, in any order and many at once, and never
-- move a message back; a stop word stops that number alone and nothing starts it again.
-- The calls run as anon, as the website makes them; rolls back.

begin;
-- The upgrade rehearsal runs this on a database that already holds rows.
delete from public.outbox; delete from public.notification_events; delete from public.alert_subscriptions;

create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'whatsapp test failed: %', p_what; end if;
end $$;
-- These look at what the caller may not, so they run as the test's superuser.
create function pg_temp.sig(p_body text) returns text language sql security definer as $$
  select 'sha256=' || encode(app.hmac_sha256(convert_to('wa_test_only', 'UTF8'), convert_to(p_body, 'UTF8')), 'hex')
$$;
create function pg_temp.state(p_channel text, p_id text) returns text language sql security definer as $$
  select concat_ws(':', o.status, o.last_error) from public.outbox o where o.channel = p_channel::public.alert_channel and o.provider_message_id = p_id
$$;
create function pg_temp.active() returns text language sql security definer as $$
  select string_agg(a.channel || right(a.address, 1), ',' order by a.address, a.channel)
    from public.alert_subscriptions a where a.double_opt_in_confirmed and a.unsubscribed_at is null
$$;
create function pg_temp.send(p_body text) returns text language sql as $$
  select public.record_whatsapp_event(p_body, pg_temp.sig(p_body))
$$;
-- Meta's envelope around `value`, and the parts that go in it.
create function pg_temp.call(variadic p_values jsonb[]) returns text language sql as $$
  select pg_temp.send(jsonb_build_object('object', 'whatsapp_business_account', 'entry', jsonb_agg(jsonb_build_object('id', '1',
    'changes', jsonb_build_array(jsonb_build_object('field', 'messages', 'value', v)))))::text) from unnest(p_values) v
$$;
create function pg_temp.report(p_id text, p_status text) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'status', p_status, 'timestamp', '1766300000', 'recipient_id', '919876543210')
         || case when p_status = 'failed' then '{"errors": [{"code": 131026, "title": "Message undeliverable"}]}' else '{}' end::jsonb
$$;
create function pg_temp.reports(variadic p jsonb[]) returns jsonb language sql as $$
  select jsonb_build_object('messaging_product', 'whatsapp', 'statuses', to_jsonb(p))
$$;
create function pg_temp.text(p_from text, p_text text, p_at timestamptz default now()) returns jsonb language sql as $$
  select jsonb_build_object('messaging_product', 'whatsapp', 'messages', jsonb_build_array(jsonb_build_object(
    'from', p_from, 'id', 'wamid.in', 'timestamp', extract(epoch from p_at)::bigint::text, 'type', 'text', 'text', jsonb_build_object('body', p_text))))
$$;

insert into public.alert_subscriptions (id, channel, address, locale, consent_notice_version, double_opt_in_confirmed, confirmed_at, confirm_token_hash, token_expires_at, unsubscribe_token_hash)
select ('00000000-0000-4000-8000-0000000031' || n)::uuid, c::public.alert_channel, a, 'en', 'test', t is null, case when t is null then now() - interval '9 days' end, t, now() + interval '1 day', repeat(u, 64)
  from (values ('01', 'whatsapp', '+919876543210', null, '0'), ('02', 'sms', '+919876543210', null, '0'), ('03', 'whatsapp', '+919876543211', null, '1'),
               ('04', 'whatsapp', '+919876543212', null, '2'), ('05', 'whatsapp', '+919876543213', null, '3'), ('06', 'whatsapp', '+919876543214', repeat('c', 64), '4')) r (n, c, a, t, u);
insert into public.notification_events (id, kind, matched_at) values ('00000000-0000-4000-8000-0000000031e1', 'scheme_opened', now());
insert into public.outbox (event_id, subscription_id, channel, status, provider_message_id, claimed_at)
select '00000000-0000-4000-8000-0000000031e1', ('00000000-0000-4000-8000-0000000031' || n)::uuid, c::public.alert_channel, 'accepted', w, now()
  from (values ('01', 'whatsapp', 'wamid.A'), ('02', 'sms', 'wamid.A'), ('03', 'whatsapp', 'wamid.B'), ('04', 'whatsapp', 'wamid.C')) r (n, c, w);

-- Signature -------------------------------------------------------------------------
set local role anon;
do $$
declare
  -- The signature was made with Node's crypto, not with our own HMAC. The escapes are Meta's.
  body constant text := '{"object":"whatsapp_business_account","entry":[],"x":"\u0928\/"}';
  sig constant text := 'sha256=a964926b1e315d0fbd113080b4b80205cd43e22d4965092d791ed5ef7cba0139';
begin
  perform pg_temp.ok(public.record_whatsapp_event(body, sig) = 'bad_signature', 'a call was accepted with no secret set');
  reset role;
  insert into app.whatsapp_webhook_secrets (secret) values ('wa_test_only'), ('wa_test_next');
  set local role anon;
  perform pg_temp.ok(public.record_whatsapp_event(body, sig) = 'accepted', 'a good signature was refused');
  perform pg_temp.ok(public.record_whatsapp_event(body || ' ', sig) = 'bad_signature', 'an altered body');
  perform pg_temp.ok(public.record_whatsapp_event(body, substr(sig, 8)) = 'bad_signature', 'a signature without its prefix');
  perform pg_temp.ok(public.record_whatsapp_event(body, 'sha256=') = 'bad_signature' and public.record_whatsapp_event(body, null) = 'bad_signature', 'an empty signature');
  perform pg_temp.ok(public.record_whatsapp_event(null, sig) = 'bad_signature', 'no body');
  begin
    perform 1 from app.whatsapp_webhook_secrets;
    raise exception 'whatsapp test failed: a visitor read the secret';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  perform pg_temp.ok(not has_table_privilege('authenticated', 'app.whatsapp_webhook_secrets', 'SELECT, INSERT'), 'staff can reach the secret');
end $$;

-- Delivery reports ------------------------------------------------------------------
set local role anon;
do $$ begin
  -- An unsigned report changes nothing.
  perform public.record_whatsapp_event('{"entry":[{"changes":[{"value":{"statuses":[{"id":"wamid.A","status":"failed"}]}}]}]}', 'sha256=00');
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.A') = 'accepted', 'an unsigned report was used');

  perform pg_temp.call(pg_temp.reports(pg_temp.report('wamid.A', 'sent')));
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.A') = 'accepted', 'sent is not news');
  perform pg_temp.call(pg_temp.reports(pg_temp.report('wamid.A', 'delivered')));
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.A') = 'delivered', 'delivered');
  -- Late, out of order and repeated.
  perform pg_temp.call(pg_temp.reports(pg_temp.report('wamid.A', s))) from unnest(array['delivered', 'sent', 'failed', 'read', 'failed', 'deleted']) s;
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.A') = 'delivered', 'a late report moved a message back');
  perform pg_temp.ok(pg_temp.state('sms', 'wamid.A') = 'accepted', 'a WhatsApp report reached an SMS');

  perform pg_temp.call(pg_temp.reports(pg_temp.report('wamid.B', 'failed'))) from generate_series(1, 2);
  perform pg_temp.call(pg_temp.reports(pg_temp.report('wamid.B', 'sent')));
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.B') = 'failed:WhatsApp error 131026', 'the failure is not shown');
  -- Proof that it arrived beats a failure, and Meta may leave 'delivered' out when it sends 'read'.
  perform pg_temp.call(pg_temp.reports(pg_temp.report('wamid.B', 'read')));
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.B') = 'delivered', 'read does not count as delivered');
end $$;
reset role;

-- A batch: several entries, two reports on one message, a person's words, other kinds.
update public.outbox set status = 'accepted' where channel = 'whatsapp';
set local role anon;
do $$ begin
  perform pg_temp.ok(pg_temp.call(
    pg_temp.reports(pg_temp.report('wamid.A', 'failed'), pg_temp.report('wamid.A', 'read'), pg_temp.report('wamid.elsewhere', 'delivered')),
    pg_temp.text('919876543219', 'Is this scheme open?'),
    '{"messages": [{"from": "919876543211", "type": "image", "image": {"id": "1", "caption": "STOP"}}], "errors": [{"code": 1}]}',
    pg_temp.reports(pg_temp.report('wamid.B', 'delivered'), pg_temp.report('wamid.C', 'failed') || '{"errors": [{"code": "+919876543212"}]}')) = 'accepted', 'batch');
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.A') = 'delivered' and pg_temp.state('whatsapp', 'wamid.B') = 'delivered', 'part of a batch was lost');
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.C') = 'failed:WhatsApp error unknown', 'something other than a code was stored');
  perform pg_temp.ok(pg_temp.active() = 'whatsapp0,sms0,whatsapp1,whatsapp2,whatsapp3', 'a batch stopped someone: ' || pg_temp.active());
end $$;

-- Signed, but not what we expect: nothing raises, nothing changes.
do $$
declare b text;
begin
  foreach b in array array['', 'STOP', '{"entry":', '{"x":"\u0000"}'] loop
    perform pg_temp.ok(pg_temp.send(b) = 'malformed', 'accepted the body ' || b);
  end loop;
  foreach b in array array['[]', 'null', '5', '{}', '{"entry": 5}', '{"entry": [null, {"changes": "x"}, {"changes": [{"value": []}]}]}',
    '{"entry": [{"changes": [{"value": {"statuses": [null, 5, "x", {}, {"id": 7, "status": "failed"}, {"status": "read"}, {"id": "wamid.C", "status": ["read"]}, {"id": "wamid.C", "status": "failed", "errors": 5}]}}]}]}',
    '{"entry": [{"changes": [{"value": {"messages": [null, "STOP", {"from": null, "text": {"body": "STOP"}}, {"from": "919876543210", "text": "STOP"}, {"from": "", "text": {"body": "STOP"}}]}}]}]}'] loop
    perform pg_temp.ok(pg_temp.send(b) = 'accepted', 'failed on the body ' || b);
  end loop;
  perform pg_temp.ok(pg_temp.state('whatsapp', 'wamid.C') = 'failed:WhatsApp error unknown' and pg_temp.active() = 'whatsapp0,sms0,whatsapp1,whatsapp2,whatsapp3', 'a bad body changed something');
end $$;
reset role;

-- A report that arrives before the worker has noted the message is asked for again; the rest of the call counts.
update public.outbox set status = 'accepted', last_error = null where provider_message_id = 'wamid.B';
update public.outbox set status = 'sending', provider_message_id = null where provider_message_id = 'wamid.C';
set local role anon;
do $$
declare early constant jsonb := pg_temp.reports(pg_temp.report('wamid.C', 'failed'), pg_temp.report('wamid.B', 'delivered'));
begin
  perform pg_temp.ok(pg_temp.call(early) = 'early' and pg_temp.state('whatsapp', 'wamid.B') = 'delivered', 'an early report was lost, or held up the others');
  perform pg_temp.ok(pg_temp.call(pg_temp.reports(pg_temp.report('wamid.C', 'sent'))) = 'accepted', 'sent was asked for again');
  reset role;
  update public.outbox set status = 'accepted', provider_message_id = 'wamid.C' where status = 'sending';
  set local role anon;
  perform pg_temp.ok(pg_temp.call(early) = 'accepted' and pg_temp.state('whatsapp', 'wamid.C') = 'failed:WhatsApp error 131026', 'the repeated report was not used');
  reset role;
  update public.outbox set status = 'sending', provider_message_id = null, claimed_at = now() - interval '3 minutes' where provider_message_id = 'wamid.C';
  set local role anon;
  perform pg_temp.ok(pg_temp.call(early) = 'accepted', 'a send that died is waited for');
end $$;

-- STOP --------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['Please stop by our office', 'don''t stop', 'stopped', 'START', 'Unsubscribe me from life?', 'STOP मत करो', 'बंद', 'यह योजना बंद करें या नहीं', ''] loop
    perform pg_temp.call(pg_temp.text('919876543210', t));
  end loop;
  perform pg_temp.ok(pg_temp.active() = 'whatsapp0,sms0,whatsapp1,whatsapp2,whatsapp3', 'an ordinary message stopped someone');

  -- The number's SMS alerts stop too, as with the stop link (0028). Nobody else's do.
  perform pg_temp.call(pg_temp.text('919876543210', E' "Stop."\n'));
  perform pg_temp.ok(pg_temp.active() = 'whatsapp1,whatsapp2,whatsapp3', 'STOP: ' || pg_temp.active());
  perform pg_temp.call(pg_temp.text('+919876543211', '“UNSUBSCRIBE”'));
  perform pg_temp.call(pg_temp.text('919876543212', '*बंद करें।*'));
  perform pg_temp.call('{"messages": [{"from": "919876543213", "type": "button", "button": {"payload": "x", "text": "Stop"}}]}');
  perform pg_temp.ok(pg_temp.active() is null, 'still active: ' || pg_temp.active());

  perform pg_temp.call(pg_temp.text('919876543210', w)) from unnest(array['START', 'Subscribe', 'yes']) w;
  perform pg_temp.ok(pg_temp.active() is null, 'START signed someone up without the double opt-in');

  -- Someone who has not confirmed yet can say no; the link in that message then does nothing.
  perform pg_temp.call(pg_temp.text('919876543214', 'stop'));
  perform pg_temp.ok(not public.confirm_subscription(repeat('c', 64)), 'a stopped sign-up could still be confirmed');
end $$;
reset role;

-- She signs up again. The old STOP, repeated, no longer counts; a new one does.
update public.alert_subscriptions set unsubscribed_at = null, confirmed_at = now() - interval '1 hour' where address = '+919876543210';
set local role anon;
do $$ begin
  perform pg_temp.call(pg_temp.text('919876543210', 'STOP', now() - interval '3 hours'));
  perform pg_temp.ok(pg_temp.active() = 'whatsapp0,sms0', 'an old STOP undid a new sign-up');
  perform pg_temp.call(pg_temp.text('919876543210', 'STOP'));
  perform pg_temp.ok(pg_temp.active() is null, 'a second STOP was ignored');
end $$;
reset role;

-- After a STOP two hours ago she confirmed SMS again and has a WhatsApp link waiting. The same STOP, repeated, touches neither.
update public.alert_subscriptions
   set unsubscribed_at = case channel when 'whatsapp' then now() - interval '2 hours' end,
       confirmed_at = now() - case channel when 'whatsapp' then interval '9 days' else interval '1 hour' end,
       confirm_token_hash = case channel when 'whatsapp' then repeat('d', 64) end, token_expires_at = now() + interval '1 day'
 where address = '+919876543210';
set local role anon;
do $$ begin
  perform pg_temp.call(pg_temp.text('919876543210', 'STOP', now() - interval '2 hours 2 seconds'));
  perform pg_temp.ok(pg_temp.active() = 'sms0', 'a repeated STOP undid a newer SMS sign-up');
  perform pg_temp.ok(public.confirm_subscription(repeat('d', 64)), 'a repeated STOP cancelled a newer confirmation link');
end $$;
reset role;

do $$ begin
  update public.outbox set status = 'opened';
  raise exception 'whatsapp test failed: an invented status was stored';
exception when check_violation then null;
end $$;

select 'whatsapp replies: pass' as result;

rollback;
