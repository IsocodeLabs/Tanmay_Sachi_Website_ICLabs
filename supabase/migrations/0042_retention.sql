-- 0042 Data-keeping job (the worker's `retention` command). Changes no row.
--
-- The published privacy policy gives one period this job can act on: a volunteer
-- application that did not lead to a placement, one year. For the other personal
-- details the Foundation chooses, as days in site_settings `retention_days`; a kind
-- with no entry is kept. Nothing is deleted while the `retention_job` switch is off.

-- Staff say here that a volunteer was placed, so the application is kept.
alter table public.leads
  drop constraint leads_status_check,
  add constraint leads_status_check check (status in ('new', 'in_progress', 'closed', 'placed'));

-- At least a week, so a payment or a confirmation link still under way (both take days at most) is never cut off.
alter table public.site_settings add constraint retention_days_valid check (
  key <> 'retention_days' or (
    jsonb_typeof(value) = 'object'
    and value - array['enquiries', 'callbacks', 'giving_details', 'newsletter_signups', 'alert_signups', 'article_feedback'] = '{}'
    and (value @? 'strict $.* ? (@.type() != "number" || @ < 7 || @ > 3650 || @.floor() != @)') is false));

-- Records of money are never deleted -------------------------------------------

-- A recorded gift, or a payment event for one that is not linked to it (a gift typed in by hand). A payment
-- that failed can still go through later under the same id.
create function app.intent_was_paid(p_intent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.donations d where d.intent_id = p_intent)
      or exists (select 1 from public.razorpay_events e
                  where e.intent_id = p_intent
                    and (e.event not in ('payment.failed', 'subscription.cancelled')
                         or exists (select 1 from public.donations d where d.razorpay_payment_id = e.razorpay_payment_id)))
$$;

-- Receipts have had their own refusal since 0023.
create function app.keep_money_records() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'donation_intents' then
    if not app.intent_was_paid(old.id) then return old; end if;
  end if;
  raise exception 'Gifts, payment records and the details of someone who paid are never deleted.'
    using errcode = 'foreign_key_violation'; -- as donations.intent_id already answers
end $$;
create trigger donations_no_delete before delete on public.donations
  for each row execute function app.keep_money_records();
create trigger razorpay_events_no_delete before delete on public.razorpay_events
  for each row execute function app.keep_money_records();
create trigger form_10bd_filings_no_delete before delete on public.form_10bd_filings
  for each row execute function app.keep_money_records();
create trigger donation_intents_keep_paid before delete on public.donation_intents
  for each row execute function app.keep_money_records();

-- A failed payment's event stays, without the link to the details that go. (0040 does the same; repeating it is harmless.)
alter table public.razorpay_events
  drop constraint razorpay_events_intent_id_fkey,
  add constraint razorpay_events_intent_id_fkey foreign key (intent_id) references public.donation_intents (id) on delete set null;

-- The job ----------------------------------------------------------------------

-- One run, in one transaction. Rows go as the admin's own delete buttons remove them: from their
-- table, and an alert sign-up takes its outbox rows along (0028). Returns the switch and a count per
-- kind, deleted or (switch off) only due; null = no period set, so kept.
create function public.run_retention() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_on boolean := coalesce((select f.enabled from public.feature_flags f where f.key = 'retention_job'), false);
  v_days jsonb := coalesce((select s.value from public.site_settings s where s.key = 'retention_days'), '{}');
  v_rows jsonb := '{}';
  v_n bigint;
  r record;
begin
  for r in select * from (values
    -- A callback about volunteering is a request to be rung, not an application.
    ('volunteer_applications', 'leads',
     $q$ enquiry_type = 'volunteering' and callback_time is null and status <> 'placed' and created_at < now() - interval '1 year' $q$),
    -- The purpose has ended once staff close it, so the days run from then.
    ('enquiries', 'leads',
     $q$ enquiry_type <> 'volunteering' and callback_time is null and status = 'closed' and updated_at < now() - $1 $q$),
    ('callbacks', 'leads',
     $q$ callback_time is not null and status = 'closed' and updated_at < now() - $1 $q$),
    ('giving_details', 'donation_intents',
     $q$ created_at < now() - $1 and not app.intent_was_paid(id) $q$),
    -- Asking again renews the link, not created_at.
    ('newsletter_signups', 'newsletter_subscribers',
     $q$ confirmed_at is null and greatest(created_at, token_expires_at) < now() - $1 $q$),
    ('alert_signups', 'alert_subscriptions',
     $q$ confirmed_at is null and greatest(created_at, token_expires_at) < now() - $1 $q$),
    ('article_feedback', 'article_feedback',
     $q$ created_at < now() - $1 $q$)
  ) as t (kind, tbl, due) loop
    v_n := null;
    if r.kind = 'volunteer_applications' or v_days ? r.kind then
      if v_on then
        execute format('delete from public.%I where %s', r.tbl, r.due) using make_interval(days => (v_days -> r.kind)::int);
        get diagnostics v_n = row_count;
      else
        execute format('select count(*) from public.%I where %s', r.tbl, r.due) into v_n using make_interval(days => (v_days -> r.kind)::int);
      end if;
    end if;
    v_rows := v_rows || jsonb_build_object(r.kind, v_n);
  end loop;
  return jsonb_build_object('enabled', v_on, 'rows', v_rows);
end $$;

revoke all on function app.intent_was_paid(uuid), app.keep_money_records() from public, anon, authenticated;
revoke all on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;
