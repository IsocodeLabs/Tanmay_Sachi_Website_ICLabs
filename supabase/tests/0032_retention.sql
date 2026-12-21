-- Data-keeping job (0042): one row just past and one exactly on every limit, each kind with a
-- period of its own. Off, it only counts. On, it deletes the due rows and leaves nothing of them
-- in any table. A kind without a period is kept, a period that makes no sense is refused, and
-- records of money cannot be deleted by anyone. Rolls back.

begin;

create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'retention test failed: %', p_what; end if;
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000032a1', 'admin32@example.invalid'),
  ('00000000-0000-4000-8000-0000000032e1', 'editor32@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000032a1', 'admin32@example.invalid', 'Admin thirty-two', 'administrator', true),
  ('00000000-0000-4000-8000-0000000032e1', 'editor32@example.invalid', 'Editor thirty-two', 'editor', true);

-- Rows named "due32…" are past their limit; "kept32…" are on it, or must stay for another reason.
insert into public.leads (source_page, locale, enquiry_type, name, email, phone, message, callback_time, consent_notice_version, status, created_at, updated_at)
select '/en/contact', 'en', t::public.enquiry_type, n, n || '@example.invalid', '9000000000', n, c, 'test', s, now() - made, now() - changed
  from (values
    ('volunteering', 'due32-volunteer-new', null, 'new', interval '1 year 1 second', interval '0'),
    ('volunteering', 'due32-volunteer-closed', null, 'closed', interval '1 year 1 second', interval '0'),
    ('volunteering', 'kept32-volunteer-one-year-today', null, 'closed', interval '1 year', interval '1 year'),
    ('volunteering', 'kept32-volunteer-placed', null, 'placed', interval '9 years', interval '9 years'),
    ('media', 'due32-enquiry', null, 'closed', interval '30 days 1 second', interval '30 days 1 second'),
    ('media', 'kept32-enquiry-closed-30-days', null, 'closed', interval '9 years', interval '30 days'),
    ('grant', 'kept32-enquiry-open', null, 'in_progress', interval '9 years', interval '9 years'),
    ('other', 'kept32-enquiry-placed', null, 'placed', interval '9 years', interval '9 years'),
    ('volunteering', 'due32-callback', 'any', 'closed', interval '20 days 1 second', interval '20 days 1 second'),
    ('volunteering', 'kept32-callback-closed-20-days', 'any', 'closed', interval '9 years', interval '20 days'),
    ('scheme_help', 'kept32-callback-open', 'any', 'new', interval '9 years', interval '9 years')
  ) as v (t, n, c, s, made, changed);

insert into public.donation_intents (id, amount_paise, frequency, name, email, address, consent_notice_version, locale, created_at) values
  ('00000000-0000-4000-8000-0000000032d1', 100, 'once', 'due32-giver', 'due32g@example.invalid', 'due32 street', 'test', 'en', now() - interval '40 days 1 second'),
  ('00000000-0000-4000-8000-0000000032d2', 100, 'once', 'due32-giver-payment-failed', 'due32f@example.invalid', null, 'test', 'en', now() - interval '40 days 1 second'),
  ('00000000-0000-4000-8000-0000000032d3', 100, 'once', 'kept32-giver-40-days', 'kept32g@example.invalid', null, 'test', 'en', now() - interval '40 days'),
  ('00000000-0000-4000-8000-0000000032d4', 100, 'once', 'kept32-giver-paid', 'kept32p@example.invalid', null, 'test', 'en', now() - interval '9 years'),
  ('00000000-0000-4000-8000-0000000032d5', 100, 'once', 'kept32-giver-paid-typed-in', 'kept32t@example.invalid', null, 'test', 'en', now() - interval '9 years'),
  ('00000000-0000-4000-8000-0000000032d6', 100, 'once', 'kept32-giver-paid-late', 'kept32l@example.invalid', null, 'test', 'en', now() - interval '9 years');
insert into public.donations (id, intent_id, razorpay_payment_id, amount_paise, payment_status, received_at) values
  ('00000000-0000-4000-8000-0000000032f4', '00000000-0000-4000-8000-0000000032d4', 'pay_32_4', 100, 'captured', now() - interval '9 years'),
  -- Staff typed this gift in before its webhook came, so only the event knows the intent.
  ('00000000-0000-4000-8000-0000000032f5', null, 'pay_32_5', 100, 'captured', now() - interval '9 years'),
  -- This payment failed first and went through later; its second webhook never came, so staff typed it in.
  ('00000000-0000-4000-8000-0000000032f6', null, 'pay_32_6', 100, 'captured', now() - interval '9 years');
insert into public.razorpay_events (event, entity_id, razorpay_payment_id, intent_id, received_at) values
  ('payment.failed', 'pay_32_2', 'pay_32_2', '00000000-0000-4000-8000-0000000032d2', now() - interval '40 days'),
  ('payment.failed', 'pay_32_4a', 'pay_32_4a', '00000000-0000-4000-8000-0000000032d4', now() - interval '9 years'),
  ('payment.captured', 'pay_32_5', 'pay_32_5', '00000000-0000-4000-8000-0000000032d5', now() - interval '9 years'),
  ('payment.failed', 'pay_32_6', 'pay_32_6', '00000000-0000-4000-8000-0000000032d6', now() - interval '9 years');
insert into public.receipts (donation_id, donor_name, amount_paise, received_at, mode, token_hash)
  values ('00000000-0000-4000-8000-0000000032f4', 'kept32-giver-paid', 100, now() - interval '9 years', 'electronic', repeat('3', 64));
insert into public.form_10bd_filings (financial_year, acknowledgement_number, filed_on) values ('2016-17', 'kept32', '2017-05-01');

insert into public.newsletter_subscribers (email, locale, consent_notice_version, created_at, token_expires_at, confirmed_at, unsubscribed_at) values
  ('due32n@example.invalid', 'en', 'test', now() - interval '60 days', now() - interval '50 days 1 second', null, null),
  ('due32stopped@example.invalid', 'en', 'test', now() - interval '50 days 1 second', null, null, now()),
  ('kept32n@example.invalid', 'en', 'test', now() - interval '9 years', now() - interval '50 days', null, null),
  ('kept32confirmed@example.invalid', 'en', 'test', now() - interval '9 years', null, now() - interval '9 years', null);
insert into public.alert_subscriptions (id, channel, address, locale, consent_notice_version, created_at, token_expires_at, double_opt_in_confirmed, confirmed_at) values
  ('00000000-0000-4000-8000-000000003251', 'email', 'due32a@example.invalid', 'en', 'test', now() - interval '70 days', now() - interval '60 days 1 second', false, null),
  ('00000000-0000-4000-8000-000000003252', 'email', 'kept32a@example.invalid', 'en', 'test', now() - interval '9 years', now() - interval '60 days', false, null),
  ('00000000-0000-4000-8000-000000003253', 'email', 'kept32ac@example.invalid', 'en', 'test', now() - interval '9 years', null, true, now() - interval '9 years');
-- What the outbox holds about someone goes with them.
insert into public.notification_events (id, kind, matched_at) values ('00000000-0000-4000-8000-000000003261', 'scheme_opened', now());
insert into public.outbox (event_id, subscription_id, channel, status, last_error) values
  ('00000000-0000-4000-8000-000000003261', '00000000-0000-4000-8000-000000003251', 'email', 'skipped', 'due32'),
  ('00000000-0000-4000-8000-000000003261', '00000000-0000-4000-8000-000000003253', 'email', 'skipped', 'kept32');

insert into public.articles (id, slug, kind) values ('00000000-0000-4000-8000-000000003271', 'article-thirty-two', 'guide');
insert into public.article_feedback (article_id, locale, helpful, comment, created_at) values
  ('00000000-0000-4000-8000-000000003271', 'en', false, 'due32', now() - interval '70 days 1 second'),
  ('00000000-0000-4000-8000-000000003271', 'en', false, 'kept32', now() - interval '70 days');

-- How many rows, in every table of the site, hold a word.
create function pg_temp.rows_with(p_word text) returns bigint language plpgsql as $$
declare
  t regclass;
  n bigint;
  total bigint := 0;
begin
  for t in select c.oid from pg_catalog.pg_class c
            where c.relnamespace in ('public'::regnamespace, 'app'::regnamespace) and c.relkind = 'r' loop
    execute format('select count(*) from %s x where x::text like %L', t, '%' || p_word || '%') into n;
    total := total + n;
  end loop;
  return total;
end $$;
create temp table before as select pg_temp.rows_with('due32') as due, pg_temp.rows_with('kept32') as kept;

-- Nobody but the background service can run it.
do $$
declare who text;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000032a1', true);
  perform set_config('request.jwt.claims', '{"aal":"aal2"}', true);
  foreach who in array array['anon', 'authenticated'] loop
    execute format('set local role %I', who);
    begin
      perform public.run_retention();
      raise exception 'retention test failed: % ran the job', who;
    exception when insufficient_privilege then null;
    end;
    reset role;
  end loop;
end $$;

-- Switch off and no periods: only volunteer applications have a limit, and they are only counted.
set local role service_role;
do $$ begin
  perform pg_temp.ok(public.run_retention() = '{"enabled": false, "rows": {"volunteer_applications": 2, "enquiries": null, "callbacks": null,
    "giving_details": null, "newsletter_signups": null, "alert_signups": null, "article_feedback": null}}', 'the count with no periods set is wrong');
end $$;
reset role;

-- An administrator sets the periods, an editor cannot, and one that makes no sense is refused.
set local role authenticated;
do $$
declare bad text;
begin
  foreach bad in array array['{"enquiries": 6}', '{"enquiries": 3651}', '{"enquiries": 0}', '{"enquiries": -30}', '{"enquiries": 30.5}',
                             '{"enquiries": "30"}', '{"enquiries": [30]}', '{"enquiries": null}', '{"enquiries": {"days": 30}}', '{"donations": 30}',
                             '{"volunteer_applications": 30}', '30', 'null', '[]', '["enquiries"]'] loop
    begin
      insert into public.site_settings (key, value) values ('retention_days', bad::jsonb);
      raise exception 'retention test failed: accepted the period %', bad;
    exception when check_violation or invalid_parameter_value then null;
    end;
  end loop;
  insert into public.site_settings (key, value) values ('retention_days', '{}');
  update public.site_settings set value = '{"enquiries": 30, "callbacks": 20, "giving_details": 40, "newsletter_signups": 50, "alert_signups": 60, "article_feedback": 70}'
   where key = 'retention_days';
  perform pg_temp.ok(found, 'an administrator could not set the periods');

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000032e1', true);
  update public.site_settings set value = '{"enquiries": 7}' where key = 'retention_days';
  perform pg_temp.ok(not found, 'an editor changed a period');
end $$;
reset role;

-- Switch off: every kind is counted and nothing changes.
set local role service_role;
create temp table counted as select public.run_retention() as result;
reset role;
do $$ begin
  perform pg_temp.ok((select result from counted) = '{"enabled": false, "rows": {"volunteer_applications": 2, "enquiries": 1, "callbacks": 1,
    "giving_details": 2, "newsletter_signups": 2, "alert_signups": 1, "article_feedback": 1}}', 'the counts are wrong: ' || (select result from counted)::text);
  perform pg_temp.ok((select due = pg_temp.rows_with('due32') and kept = pg_temp.rows_with('kept32') from before), 'the job changed rows with the switch off');
end $$;
-- A missing switch is an off switch.
savepoint no_switch;
delete from public.feature_flags where key = 'retention_job';
do $$ begin perform pg_temp.ok(public.run_retention() ->> 'enabled' = 'false', 'the job ran without its switch'); end $$;
rollback to no_switch;

-- Switch on: the same rows go, whole, and only those.
update public.feature_flags set enabled = true where key = 'retention_job';
set local role service_role;
do $$ begin
  perform pg_temp.ok(public.run_retention() = (select jsonb_set(result, '{enabled}', 'true') from counted), 'it deleted other rows than it had counted');
end $$;
reset role;
do $$ begin
  perform pg_temp.ok(pg_temp.rows_with('due32') = 0, 'something of a deleted person was left behind');
  perform pg_temp.ok((select kept from before) = pg_temp.rows_with('kept32'), 'a row that should stay was deleted');
  perform pg_temp.ok((select count(*) = 4 and bool_or(entity_id = 'pay_32_2' and intent_id is null) from public.razorpay_events where entity_id like 'pay\_32%'),
                     'a payment event was lost, or still points at deleted details');
  perform pg_temp.ok(not exists (select 1 from jsonb_each_text(public.run_retention() -> 'rows') where value <> '0'), 'a second run found more to delete');
end $$;

-- Records of money, tried as the job's own owner and as the background service.
create function pg_temp.refused(p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'retention test failed: allowed %', p_sql;
exception
  when foreign_key_violation then null;
  when raise_exception then
    if sqlerrm like 'retention test failed%' then raise; end if;
end $$;
do $$
declare
  who text;
  q text;
begin
  foreach who in array array[current_user::text, 'service_role'] loop
    execute format('set local role %I', who);
    foreach q in array array[
      $q$delete from public.receipts where donor_name = 'kept32-giver-paid'$q$,
      $q$delete from public.donations where razorpay_payment_id = 'pay_32_4'$q$,
      $q$delete from public.donations where razorpay_payment_id = 'pay_32_5'$q$,
      $q$delete from public.razorpay_events where entity_id = 'pay_32_2'$q$,
      $q$delete from public.form_10bd_filings where financial_year = '2016-17'$q$,
      $q$delete from public.donation_intents where name = 'kept32-giver-paid'$q$,
      $q$delete from public.donation_intents where name = 'kept32-giver-paid-typed-in'$q$,
      $q$delete from public.donation_intents where name = 'kept32-giver-paid-late'$q$] loop
      perform pg_temp.refused(q);
    end loop;
    reset role;
  end loop;
end $$;

select 'retention: pass' as result;

rollback;
