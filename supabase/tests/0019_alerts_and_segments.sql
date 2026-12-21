-- Scheme alerts and newsletter segments (0028): nobody can read, confirm or
-- change another person's subscription; a confirmed one is never touched by a
-- new sign-up; one event makes exactly one message per matching subscriber.
-- Runs in a transaction; rolls back.

begin;

-- The engine below works on every waiting event and subscriber, so start with none (rolled back at the end).
delete from public.outbox;
delete from public.notification_events;
delete from public.alert_subscriptions;

insert into app.form_secrets (secret_hash) values (encode(sha256(convert_to('test-secret', 'UTF8')), 'hex'));

create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'alerts test failed: %', p_what; end if;
end $$;
-- A sign-up row as the website builds it; the one-letter arguments become token hashes.
create function pg_temp.alert(p_channel text, p_address text, p_confirm text, p_stop text, p_states text[] default '{}', p_categories text[] default '{}')
returns jsonb language sql as $$
  select jsonb_build_object('channel', p_channel, 'address', p_address, 'locale', 'en', 'states', p_states, 'categories', p_categories,
                            'consent_notice_version', 'test', 'confirm_token_hash', repeat(p_confirm, 64),
                            'token_expires_at', now() + interval '1 day', 'unsubscribe_token_hash', repeat(p_stop, 64))
$$;
create function pg_temp.news(p_email text, p_confirm text, p_stop text, p_segment text default null, p_ttl interval default '1 day')
returns jsonb language sql as $$
  select jsonb_build_object('email', p_email, 'locale', 'en', 'segment', p_segment, 'consent_notice_version', 'test',
                            'confirm_token_hash', repeat(p_confirm, 64), 'token_expires_at', now() + p_ttl,
                            'unsubscribe_token_hash', repeat(p_stop, 64))
$$;

-- As a visitor ------------------------------------------------------------------
set local role anon;

-- Without the website's secret nothing can be asked for, and the tables stay shut.
select set_config('request.headers', '', true);
do $$
declare q text;
begin
  foreach q in array array[
    $q$select public.request_newsletter(pg_temp.news('x@example.invalid', '1', '2'))$q$,
    $q$select public.request_alerts(pg_temp.alert('email', 'x@example.invalid', '1', '2'))$q$,
    $q$select public.confirm_template('sms', 'en')$q$,
    $q$select * from public.message_templates$q$,
    $q$select * from public.outbox$q$,
    $q$select public.queue_alerts()$q$,
    $q$select * from public.claim_alerts(1)$q$] loop
    begin
      execute q;
      raise exception 'alerts test failed: a visitor could run %', q;
    exception when insufficient_privilege then null;
    end;
  end loop;
  perform set_config('request.headers', '{"x-form-secret": "test-secret"}', true);
  begin
    insert into public.alert_subscriptions (channel, address, locale, consent_notice_version) values ('email', 'x@example.invalid', 'en', 'test');
    raise exception 'alerts test failed: a direct sign-up skipped request_alerts';
  exception when insufficient_privilege then null;
  end;
  -- Malformed sign-ups are refused by the table itself.
  foreach q in array array[
    $q$select public.request_alerts(pg_temp.alert('sms', '98765', '1', '2'))$q$,
    $q$select public.request_alerts(pg_temp.alert('email', '+919876543210', '1', '2'))$q$,
    $q$select public.request_alerts(pg_temp.alert('email', 'x@example.invalid', '1', '2', array['Maharashtra']))$q$] loop
    begin
      execute q;
      raise exception 'alerts test failed: accepted %', q;
    exception when check_violation then null;
    end;
  end loop;
  begin
    perform public.request_alerts(pg_temp.alert('email', 'x@example.invalid', '1', '2') - 'unsubscribe_token_hash');
    raise exception 'alerts test failed: sign-up without a way to stop';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.request_newsletter(pg_temp.news('x@example.invalid', '1', '2', 'robots'));
    raise exception 'alerts test failed: an invented segment was accepted';
  exception when invalid_text_representation then null;
  end;
end $$;

-- Newsletter: ask, expire, ask again, confirm, and then nobody else can touch it.
do $$
declare none jsonb := public.subscription_preferences(repeat('9', 64));
begin
  perform pg_temp.ok(public.request_newsletter(pg_temp.news('a@example.invalid', '1', 'a', 'grant', '-1 hour')) = 'confirm', 'first sign-up');
  perform pg_temp.ok(not public.confirm_subscription(repeat('1', 64)), 'an expired link confirmed');
  perform pg_temp.ok(public.request_newsletter(pg_temp.news('A@example.invalid', '2', 'a')) = 'confirm', 'a fresh link after expiry');
  perform pg_temp.ok(public.subscription_preferences(repeat('a', 64)) = none, 'an unconfirmed address is visible');
  perform pg_temp.ok(not public.set_newsletter_segment(repeat('a', 64), 'media'), 'an unconfirmed row was changed');
  perform pg_temp.ok(public.confirm_subscription(repeat('2', 64)), 'the fresh link did not confirm');
  perform pg_temp.ok(not public.confirm_subscription(repeat('2', 64)), 'a link worked twice');
  perform pg_temp.ok(public.subscription_preferences(repeat('a', 64)) #>> '{newsletter,segment}' = 'grant', 'the first choice was lost');

  perform pg_temp.ok(public.request_newsletter(pg_temp.news('a@example.invalid', '3', 'a', 'media')) = 'active', 'confirmed address not recognised');
  perform pg_temp.ok(public.subscription_preferences(repeat('a', 64)) #>> '{newsletter,segment}' = 'grant', 'a sign-up changed a confirmed subscription');
  perform pg_temp.ok(not public.confirm_subscription(repeat('3', 64)), 'a sign-up left a token on a confirmed subscription');

  perform pg_temp.ok(public.request_newsletter(pg_temp.news('b@example.invalid', '4', 'b', 'csr_partnership')) = 'confirm', 'second person');
  perform pg_temp.ok(public.confirm_subscription(repeat('4', 64)), 'second person confirms');
  perform pg_temp.ok(public.set_newsletter_segment(repeat('b', 64), 'volunteering'), 'own segment not saved');
  perform pg_temp.ok(not public.set_newsletter_segment(repeat('9', 64), 'volunteering'), 'an unknown token changed someone');
  perform pg_temp.ok(public.subscription_preferences(repeat('a', 64)) #>> '{newsletter,segment}' = 'grant', 'one person changed another');

  -- Unsubscribing is final until a new link is used, and it cancels a waiting one.
  perform pg_temp.ok(public.unsubscribe_newsletter(repeat('b', 64)), 'unsubscribe');
  perform pg_temp.ok(public.request_newsletter(pg_temp.news('b@example.invalid', '5', 'b')) = 'confirm', 'sign up again');
  perform pg_temp.ok(public.subscription_preferences(repeat('b', 64)) = none, 'active again before confirming');
  perform public.unsubscribe_newsletter(repeat('b', 64));
  perform pg_temp.ok(not public.confirm_subscription(repeat('5', 64)), 'a cancelled link confirmed');
  perform public.request_newsletter(pg_temp.news('b@example.invalid', '6', 'b'));
  perform pg_temp.ok(public.confirm_subscription(repeat('6', 64)), 'could not come back');
end $$;

-- Alerts: Maharashtra credit, everything, Gujarat only, never confirmed, and a phone.
do $$
begin
  perform public.request_alerts(pg_temp.alert('email', 'mh@example.invalid', '1', 'c', array['IN-MH'], array['Credit']));
  perform public.request_alerts(pg_temp.alert('email', 'all@example.invalid', '2', 'd'));
  perform public.request_alerts(pg_temp.alert('email', 'gj@example.invalid', '3', 'e', array['IN-GJ']));
  perform public.request_alerts(pg_temp.alert('email', 'never@example.invalid', '4', 'f'));
  perform public.request_alerts(pg_temp.alert('sms', '+919876543210', '5', '0'));
  perform public.request_alerts(pg_temp.alert('whatsapp', '+919876543210', '7', '0'));
  perform pg_temp.ok(public.confirm_subscription(repeat('1', 64)) and public.confirm_subscription(repeat('2', 64))
                     and public.confirm_subscription(repeat('3', 64)) and public.confirm_subscription(repeat('5', 64)), 'alert links');

  perform pg_temp.ok(public.request_alerts(pg_temp.alert('email', 'mh@example.invalid', '8', 'c', array['IN-GJ'])) = 'active', 'confirmed alert not recognised');
  perform pg_temp.ok(public.subscription_preferences(repeat('c', 64)) #> '{alerts,0,states}' = '["IN-MH"]', 'a sign-up changed confirmed alerts');
  perform pg_temp.ok(not public.set_alert_choices(repeat('c', 64), 'sms', '{}', '{}'), 'a token reached another channel');
  perform pg_temp.ok(not public.unsubscribe_alerts(repeat('9', 64)), 'an unknown token stopped someone');
  perform pg_temp.ok(public.subscription_preferences(repeat('c', 64)) -> 'newsletter' = 'null', 'alerts read as a newsletter');
  perform pg_temp.ok(public.subscription_preferences(repeat('c', 64))::text not like '%example%', 'preferences show an address');
  perform pg_temp.ok(jsonb_array_length(public.subscription_preferences(repeat('0', 64)) -> 'alerts') = 1, 'the unconfirmed WhatsApp row is shown');
  -- Stopping the newsletter leaves alerts alone, and the other way round.
  perform pg_temp.ok(not public.unsubscribe_newsletter(repeat('c', 64)), 'newsletter unsubscribe reached alerts');
end $$;

-- As staff: events ----------------------------------------------------------------
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000e1', 'editor@example.invalid'), ('00000000-0000-4000-8000-0000000000a1', 'admin@example.invalid');
insert into public.admin_users (id, email, display_name, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'editor@example.invalid', 'Editor', 'editor'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.invalid', 'Admin', 'administrator');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000e1', true), set_config('request.jwt.claims', '{"aal": "aal2"}', true);

create function pg_temp.pending() returns text language sql as $$
  select string_agg(s.slug || ':' || e.kind, ',' order by s.slug) from public.notification_events e join public.schemes s on s.id = e.scheme_id where e.matched_at is null
$$;
create function pg_temp.sent(p_slug text) returns text language sql as $$
  select string_agg(split_part(a.address, '@', 1) || '/' || e.kind, ',' order by a.address)
    from public.outbox o join public.notification_events e on e.id = o.event_id join public.schemes s on s.id = e.scheme_id
    join public.alert_subscriptions a on a.id = o.subscription_id where s.slug = p_slug and a.channel = 'email'
$$;

set local role authenticated;
do $$
declare
  v uuid;
  base constant jsonb := '{"slug": "al-mh", "title": "MH loan", "state": "IN-MH", "category": "Credit", "women_relevance": "women_only", "source_name": "Portal", "source_url": "https://example.org/a"}';
begin
  v := public.save_scheme(null, base);
  perform public.save_scheme(v, '{"closes_on": "2027-03-31"}');
  perform pg_temp.ok((select closes_on from public.schemes where id = v) = '2027-03-31', 'closing date not saved');
  perform pg_temp.ok(exists (select 1 from public.scheme_revisions where scheme_id = v and changed_fields = array['closes_on']), 'closing date not in the revisions');
  begin
    insert into public.notification_events (scheme_id, kind) values (v, 'scheme_shut');
    raise exception 'alerts test failed: staff wrote an event by hand';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.queue_alerts();
    raise exception 'alerts test failed: staff ran the engine';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.message_templates (key, channel, language, provider_ref, body) values ('confirm', 'sms', 'en', '1', '{{link}}');
    raise exception 'alerts test failed: an editor changed the message templates';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
declare v uuid := (select id from public.schemes where slug = 'al-mh');
begin
  perform pg_temp.ok(pg_temp.pending() is null, 'a draft made an event');
  set local role authenticated;
  update public.schemes set verified_at = now(), verifying_editor = '00000000-0000-4000-8000-0000000000e1', is_published = true, published_at = now() where id = v;
  reset role;
  perform pg_temp.ok(pg_temp.pending() = 'al-mh:scheme_opened', 'publishing did not open it');
  insert into public.scheme_tranches (scheme_id, position, label, max_paise) values (v, 1, '{"en": "Small"}', 5000000);
  update public.schemes set fields = '{"how": "online"}' where id = v;
  perform pg_temp.ok(pg_temp.pending() = 'al-mh:scheme_opened', 'a detail hid or doubled the opening');

  -- The switch is off: nothing moves.
  perform pg_temp.ok(public.queue_alerts() = 0 and pg_temp.pending() is not null and not exists (select 1 from public.claim_alerts(10)), 'the switch was ignored');
  update public.feature_flags set enabled = true where key = 'outbound_alerts';
  perform pg_temp.ok(public.queue_alerts() = 3, 'wrong number of messages');  -- all, mh, and the phone
  perform pg_temp.ok(pg_temp.sent('al-mh') = 'all/scheme_opened,mh/scheme_opened', 'wrong people: ' || pg_temp.sent('al-mh'));
  perform pg_temp.ok(public.queue_alerts() = 0, 'a second run queued again');

  -- Wording and re-verification are not news; a fact is, once; withdraw and publish again is not.
  update public.schemes set summary = 'New words', verified_at = now() where id = v;
  perform pg_temp.ok(pg_temp.pending() is null, 'wording made an event');
  update public.schemes set is_published = false where id = v;
  update public.schemes set is_published = true, published_at = now() where id = v;
  perform pg_temp.ok(pg_temp.pending() is null, 'publishing again made a second opening');
  update public.schemes set category = 'Loans' where id = v;
  update public.schemes set category = 'Credit' where id = v;
  perform pg_temp.ok(pg_temp.pending() = 'al-mh:scheme_changed', 'a change was missed or doubled');
  update public.schemes set status = 'shut' where id = v;
  perform pg_temp.ok(pg_temp.pending() = 'al-mh:scheme_shut', 'shut did not replace the change');
  perform pg_temp.ok(public.queue_alerts() = 3, 'shut not matched');
  update public.schemes set status = 'open' where id = v;
  perform pg_temp.ok(pg_temp.pending() = 'al-mh:scheme_opened', 'reopening missed');
  -- Shut again before the run: the opening is no longer true and must not be sent.
  update public.schemes set is_published = false where id = v;
  perform pg_temp.ok(public.queue_alerts() = 0 and pg_temp.pending() is null, 'a withdrawn scheme was announced');

  -- Closing soon: once per date, again only for a new date; today counts, yesterday does not.
  update public.schemes set is_published = true, closes_on = (now() at time zone 'Asia/Kolkata')::date + 8 where id = v;
  perform public.queue_alerts();
  perform pg_temp.ok(not exists (select 1 from public.notification_events where kind = 'scheme_closing'), 'eight days is not closing soon');
  update public.schemes set closes_on = closes_on - 1 where id = v;
  perform pg_temp.ok(public.queue_alerts() = 3 and public.queue_alerts() = 0, 'closing soon not sent exactly once');
  update public.schemes set closes_on = closes_on - 7 where id = v;
  perform pg_temp.ok(public.queue_alerts() = 3, 'a new closing date was not announced');
  perform pg_temp.ok((select count(*) from public.notification_events where kind = 'scheme_closing') = 2, 'closing events');
  update public.schemes set closes_on = closes_on - 1 where id = v;
  perform public.queue_alerts();
  perform pg_temp.ok((select count(*) from public.notification_events where kind = 'scheme_closing') = 2, 'a past date was announced as closing');

  -- A general scheme is not on the public lists, so it alerts nobody; a week-old event is not news.
  update public.schemes set women_relevance = 'general', status = 'shut' where id = v;
  perform pg_temp.ok(public.queue_alerts() = 0, 'a general scheme alerted people');
  update public.schemes set women_relevance = 'women_only', status = 'open' where id = v;
  update public.notification_events set created_at = now() - interval '8 days' where matched_at is null;
  perform pg_temp.ok(public.queue_alerts() = 0, 'an old event was sent');
end $$;

-- Claiming ---------------------------------------------------------------------------
do $$
declare
  r record;
  n int;
begin
  delete from public.outbox;
  update public.schemes set state = 'IN-GJ' where slug = 'al-mh';
  perform pg_temp.ok(public.queue_alerts() = 3 and pg_temp.sent('al-mh') = 'all/scheme_changed,gj/scheme_changed', 'state match');

  set local role anon;
  perform public.unsubscribe_alerts(repeat('e', 64));  -- gj changes her mind after matching
  reset role;
  select * into r from public.claim_alerts(1);
  perform pg_temp.ok(r.slug = 'al-mh' and r.attempts = 1 and (select status from public.outbox where id = r.id) = 'sending', 'claim');
  select count(*) into n from public.claim_alerts(10);
  perform pg_temp.ok(n = 1, 'a claimed or unsubscribed row was handed out');
  perform pg_temp.ok((select count(*) from public.outbox where status = 'skipped') = 1, 'the unsubscribed row was not skipped');

  -- Crash: a row left 'sending' is never handed out again, only written off.
  update public.outbox set claimed_at = now() - interval '2 hours' where status = 'sending';
  perform pg_temp.ok(not exists (select 1 from public.claim_alerts(10)), 'a message with an unknown outcome was offered again');
  perform public.queue_alerts();
  perform pg_temp.ok((select count(*) from public.outbox where status = 'failed') = 2 and not exists (select 1 from public.claim_alerts(10)), 'stuck rows');

  -- A refused message waits before the next try.
  update public.outbox set status = 'pending', claimed_at = now() where id = r.id;
  perform pg_temp.ok(not exists (select 1 from public.claim_alerts(10)), 'retried in the same run');
  update public.outbox set claimed_at = now() - interval '11 minutes' where id = r.id;
  perform pg_temp.ok((select attempts from public.claim_alerts(10)) = 2, 'no second try');

  -- One delivery per event, subscriber and channel, whatever the worker does.
  begin
    insert into public.outbox (event_id, subscription_id, channel) select event_id, subscription_id, channel from public.outbox limit 1;
    raise exception 'alerts test failed: a second delivery was stored';
  exception when unique_violation then null;
  end;
end $$;

-- As an administrator: templates and deletion on request ------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
set local role authenticated;
do $$
declare b text;
begin
  foreach b in array array['Confirm your alerts.', 'Confirm: {{link}} {{name}}', 'Confirm: {link}'] loop
    begin
      insert into public.message_templates (key, channel, language, provider_ref, body) values ('confirm', 'sms', 'en', '1', b);
      raise exception 'alerts test failed: accepted the template "%"', b;
    exception when check_violation then null;
    end;
  end loop;
  insert into public.message_templates (key, channel, language, provider_ref, status, body) values
    ('confirm', 'sms', 'en', 'DLT-1', 'approved', 'Confirm: {{link}}'), ('confirm', 'sms', 'hi', 'DLT-2', 'draft', 'x {{link}}');
  -- She was sent an alert, and can still be deleted.
  delete from public.alert_subscriptions where address = 'all@example.invalid';
  perform pg_temp.ok(not exists (select 1 from public.alert_subscriptions where address = 'all@example.invalid'), 'deletion on request');
end $$;
reset role;
set local role anon;
do $$ begin
  perform pg_temp.ok(public.confirm_template('sms', 'hi') ->> 'provider_ref' = 'DLT-1', 'a draft wording was handed out, or no English fallback');
  perform pg_temp.ok(public.confirm_template('whatsapp', 'en') is null, 'a wording for an unprepared channel');
end $$;
reset role;

select 'scheme alerts and segments: pass' as result;

rollback;
