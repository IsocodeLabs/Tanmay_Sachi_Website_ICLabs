-- 0028 Scheme alerts and newsletter segments (WP17, WP24; mockable part of WP25, WP26).
--
-- 1. schemes.closes_on, the closing date a deadline alert needs.
-- 2. Newsletter segment, and sign-up functions that never touch a confirmed row.
-- 3. The alert engine: one pending event per scheme, matched to confirmed
--    subscribers in one transaction, then claimed row by row for sending.
-- 4. Approved wording for WhatsApp and SMS.

-- 1. Closing date ------------------------------------------------------------

alter table public.schemes add column closes_on date;

-- Same columns in the same order, with closes_on added at the end.
create or replace view public.schemes_public with (security_invoker = false) as
  select s.id, s.slug, s.title, s.summary, s.status, s.state, s.category, s.fields,
         s.source_name, s.source_url, s.licence, s.fetched_at, s.verified_at, s.women_relevance,
         (s.verified_at is null or s.verified_at < now() - interval '90 days') as is_stale,
         s.closes_on
    from public.schemes s
   where s.is_published;

create or replace function app.scheme_material_fields() returns text[]
language sql immutable set search_path = '' as $$
  select array['slug', 'title', 'summary', 'status', 'state', 'category', 'fields',
               'source_name', 'source_url', 'licence', 'fetched_at', 'women_relevance', 'closes_on']
$$;

-- As in 0010, with closes_on.
create or replace function public.save_scheme(p_id uuid, p_row jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_row jsonb := (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(p_row) as e(k, v)
                   where k = any (app.scheme_material_fields()));
  v_prev jsonb := '{}';
  v_id uuid := p_id;
begin
  if p_id is null then
    insert into public.schemes (slug, title, summary, status, state, category, fields, source_name, source_url,
                                licence, fetched_at, women_relevance, closes_on, created_by, updated_by)
    select r.slug, r.title, r.summary, coalesce(r.status, 'open'), coalesce(r.state, 'central'), r.category,
           coalesce(r.fields, '{}'), r.source_name, r.source_url, r.licence, r.fetched_at, r.women_relevance,
           r.closes_on, auth.uid(), auth.uid()
      from jsonb_populate_record(null::public.schemes, v_row) r
    returning id into v_id;
  else
    v_prev := (select to_jsonb(s) from public.schemes s where s.id = p_id);
    if v_prev is null then raise exception 'That scheme no longer exists.'; end if;
    update public.schemes s
       set (slug, title, summary, status, state, category, fields, source_name, source_url, licence, fetched_at, women_relevance, closes_on)
         = (select r.slug, r.title, r.summary, r.status, r.state, r.category, r.fields, r.source_name, r.source_url,
                   r.licence, r.fetched_at, r.women_relevance, r.closes_on
              from jsonb_populate_record(s, v_row) r),
           updated_by = auth.uid()
     where s.id = p_id;
  end if;
  perform app.write_scheme_revision(v_id, v_prev, 'editor', 'accepted');
  return v_id;
end $$;

-- As in 0010, with closes_on.
create or replace function public.approve_change_signal(p_signal uuid, p_summary text, p_hi_title text, p_hi_summary text)
returns uuid language plpgsql set search_path = '' as $$
declare
  sig public.change_signals;
  v_prop jsonb;
  v_prev jsonb := '{}';
  v_id uuid;
begin
  select * into sig from public.change_signals where id = p_signal for update;
  if sig.id is null or sig.status <> 'open' then raise exception 'This change has already been reviewed.'; end if;
  v_prop := coalesce(sig.detail -> 'proposed', '{}');
  if nullif(btrim(p_summary), '') is not null then v_prop := v_prop || jsonb_build_object('summary', btrim(p_summary)); end if;

  v_id := sig.scheme_id;
  if v_id is null then
    v_id := public.save_scheme(null, v_prop);  -- writes the creating revision
  else
    v_prev := (select to_jsonb(s) from public.schemes s where s.id = v_id);
    update public.schemes s
       set (title, summary, status, state, category, fields, source_name, source_url, licence, fetched_at, women_relevance, closes_on)
         = (select r.title, r.summary, r.status, r.state, r.category, r.fields, r.source_name, r.source_url,
                   r.licence, r.fetched_at, r.women_relevance, r.closes_on
              from jsonb_populate_record(s, v_prop - 'slug') r),
           updated_by = auth.uid()
     where s.id = v_id;
  end if;

  update public.schemes
     set verified_at = now(), verifying_editor = auth.uid(), is_published = true,
         published_at = coalesce(published_at, now())
   where id = v_id;

  if nullif(btrim(p_hi_title), '') is not null then
    insert into public.scheme_translations (scheme_id, locale, title, summary, status, approved_by, approved_at)
    values (v_id, 'hi', btrim(p_hi_title), nullif(btrim(p_hi_summary), ''), 'published', auth.uid(), now())
    on conflict (scheme_id, locale) do update
      set title = excluded.title, summary = excluded.summary, status = 'published', ai_drafted = false,
          approved_by = excluded.approved_by, approved_at = excluded.approved_at;
  end if;

  if sig.scheme_id is not null then
    perform app.write_scheme_revision(v_id, v_prev, 'ingestion', 'accepted', jsonb_build_object('signal', sig.id));
  end if;
  update public.change_signals
     set status = 'accepted', scheme_id = v_id, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_signal;
  return v_id;
end $$;

-- 2. Sign-up, choices and unsubscribe -----------------------------------------

-- The audiences are the seven choices of "I am getting in touch about" on Contact (0005).
alter table public.newsletter_subscribers add column segment public.enquiry_type;

-- The token hash is the same for an address on both lists, so one link in any
-- mail can show that address's choices. A phone number may be on WhatsApp and SMS.
alter table public.alert_subscriptions
  add column unsubscribe_token_hash text check (unsubscribe_token_hash ~ '^[0-9a-f]{64}$'),
  add constraint alert_address_fits_channel check (
    case channel when 'email' then address = lower(address) and address ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
                 else address ~ '^\+[1-9][0-9]{7,14}$' end),
  add constraint alert_choices_are_short check (
    cardinality(states) <= 40 and cardinality(categories) <= 50
    and length(array_to_string(states, '')) <= 400 and length(array_to_string(categories, '')) <= 5000
    and array_to_string(states, ',') ~ '^((central|IN-[A-Z]{2})(,(central|IN-[A-Z]{2}))*)?$');
create unique index alert_subscriptions_token on public.alert_subscriptions (channel, unsubscribe_token_hash);

-- Sign-ups go through request_alerts only.
revoke insert on public.alert_subscriptions from anon;
drop policy alert_subscriptions_visitor_insert on public.alert_subscriptions;

-- Both request functions answer the website, never the visitor, which message to
-- send: 'confirm' (a link to confirm) or 'active' (already confirmed; nothing
-- changed). An unconfirmed or unsubscribed address gets a fresh link and receives
-- nothing until that link is used.
create function public.request_newsletter(p_row jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.newsletter_subscribers := jsonb_populate_record(null::public.newsletter_subscribers, p_row);
  s public.newsletter_subscribers;
begin
  if not public.from_website() then
    raise exception 'request_newsletter: not from the website' using errcode = '42501';
  end if;
  select * into s from public.newsletter_subscribers n
   where lower(n.email) = lower(r.email)
   order by (n.confirmed_at is not null and n.unsubscribed_at is null) desc limit 1 for update;
  if s.id is null then
    insert into public.newsletter_subscribers
      (email, locale, segment, consent_notice_version, confirm_token_hash, token_expires_at, unsubscribe_token_hash)
    values (r.email, r.locale, r.segment, r.consent_notice_version, r.confirm_token_hash, r.token_expires_at, r.unsubscribe_token_hash);
    return 'confirm';
  end if;
  if s.confirmed_at is not null and s.unsubscribed_at is null then
    -- Rows older than 0024 have no link yet; the hash comes from the address itself.
    update public.newsletter_subscribers n set unsubscribe_token_hash = r.unsubscribe_token_hash
     where n.id = s.id and n.unsubscribe_token_hash is null;
    return 'active';
  end if;
  update public.newsletter_subscribers n
     set locale = r.locale, segment = coalesce(r.segment, n.segment), consent_notice_version = r.consent_notice_version,
         confirm_token_hash = r.confirm_token_hash, token_expires_at = r.token_expires_at,
         unsubscribe_token_hash = coalesce(n.unsubscribe_token_hash, r.unsubscribe_token_hash)
   where n.id = s.id;
  return 'confirm';
end $$;

create function public.request_alerts(p_row jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.alert_subscriptions := jsonb_populate_record(null::public.alert_subscriptions, p_row);
  s public.alert_subscriptions;
begin
  if not public.from_website() then
    raise exception 'request_alerts: not from the website' using errcode = '42501';
  end if;
  if r.unsubscribe_token_hash is null then
    raise exception 'request_alerts: an alert needs a way to stop it' using errcode = '22023';
  end if;
  select * into s from public.alert_subscriptions a where a.channel = r.channel and a.address = r.address for update;
  if s.id is null then
    insert into public.alert_subscriptions
      (channel, address, locale, states, categories, consent_notice_version, confirm_token_hash, token_expires_at, unsubscribe_token_hash)
    values (r.channel, r.address, r.locale, coalesce(r.states, '{}'), coalesce(r.categories, '{}'), r.consent_notice_version,
            r.confirm_token_hash, r.token_expires_at, r.unsubscribe_token_hash);
    return 'confirm';
  end if;
  if s.double_opt_in_confirmed and s.unsubscribed_at is null then return 'active'; end if;
  update public.alert_subscriptions a
     set locale = r.locale, states = coalesce(r.states, '{}'), categories = coalesce(r.categories, '{}'),
         consent_notice_version = r.consent_notice_version, confirm_token_hash = r.confirm_token_hash,
         token_expires_at = r.token_expires_at, unsubscribe_token_hash = r.unsubscribe_token_hash
   where a.id = s.id;
  return 'confirm';
end $$;

-- As in 0007, and it now also brings back someone who unsubscribed and signed up again.
create or replace function public.confirm_subscription(p_token_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers
     set confirmed_at = now(), unsubscribed_at = null, confirm_token_hash = null, token_expires_at = null
   where confirm_token_hash = p_token_hash and token_expires_at > now()
     and (confirmed_at is null or unsubscribed_at is not null);
  if found then return true; end if;
  update public.alert_subscriptions
     set double_opt_in_confirmed = true, confirmed_at = now(), unsubscribed_at = null,
         confirm_token_hash = null, token_expires_at = null
   where confirm_token_hash = p_token_hash and token_expires_at > now()
     and (not double_opt_in_confirmed or unsubscribed_at is not null);
  return found;
end $$;

-- As in 0024, and it now also cancels a confirmation link still waiting in the inbox.
create or replace function public.unsubscribe_newsletter(p_token_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers
     set unsubscribed_at = coalesce(unsubscribed_at, now()), confirm_token_hash = null, token_expires_at = null
   where unsubscribe_token_hash = p_token_hash;
  return found;
end $$;

-- Every channel of the address: someone who says stop on WhatsApp means SMS too.
create function public.unsubscribe_alerts(p_token_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.alert_subscriptions
     set unsubscribed_at = coalesce(unsubscribed_at, now()), confirm_token_hash = null, token_expires_at = null
   where unsubscribe_token_hash = p_token_hash;
  return found;
end $$;

-- The preferences page: what the address behind the presented token gets now.
-- Never the address itself, and an unknown token reads the same as "nothing".
create function public.subscription_preferences(p_token_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'newsletter', (select jsonb_build_object('segment', n.segment) from public.newsletter_subscribers n
                    where n.unsubscribe_token_hash = p_token_hash and n.confirmed_at is not null and n.unsubscribed_at is null),
    'alerts', coalesce((select jsonb_agg(jsonb_build_object('channel', a.channel, 'states', a.states, 'categories', a.categories) order by a.channel)
                          from public.alert_subscriptions a
                         where a.unsubscribe_token_hash = p_token_hash and a.double_opt_in_confirmed and a.unsubscribed_at is null), '[]'))
$$;

create function public.set_newsletter_segment(p_token_hash text, p_segment public.enquiry_type) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers set segment = p_segment
   where unsubscribe_token_hash = p_token_hash and confirmed_at is not null and unsubscribed_at is null;
  return found;
end $$;

create function public.set_alert_choices(p_token_hash text, p_channel public.alert_channel, p_states text[], p_categories text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.alert_subscriptions set states = coalesce(p_states, '{}'), categories = coalesce(p_categories, '{}')
   where unsubscribe_token_hash = p_token_hash and channel = p_channel and double_opt_in_confirmed and unsubscribed_at is null;
  return found;
end $$;

-- 3. Wording for WhatsApp and SMS ----------------------------------------------

-- WhatsApp needs a template approved by Meta, SMS one registered on the DLT
-- platform. Email wording lives in code. Only 'approved' rows are ever sent.
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null check (key in ('confirm', 'scheme_opened', 'scheme_changed', 'scheme_closing', 'scheme_shut')),
  channel public.alert_channel not null check (channel <> 'email'),
  language public.locale not null,
  provider_ref text not null check (length(btrim(provider_ref)) between 1 and 200),  -- WhatsApp template name or DLT template id
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected')),
  body text not null check (length(btrim(body)) between 1 and 1000),
  updated_by uuid references public.admin_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (key, channel, language),
  constraint only_known_variables check (
    regexp_replace(body, '\{\{(title|link|closes_on|stop_link)\}\}', '', 'g') !~ '[{}]'),
  -- A confirmation carries the link to confirm; every alert says how to stop.
  constraint has_its_link check (position(case key when 'confirm' then '{{link}}' else '{{stop_link}}' end in body) > 0)
);
create trigger message_templates_touch before update on public.message_templates
  for each row execute function app.touch_updated_at();
select app.secure_table('public.message_templates', 'admin', 'admin');

-- The website sends the confirmation itself, so it may read that one wording.
create function public.confirm_template(p_channel public.alert_channel, p_locale public.locale) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.from_website() then
    raise exception 'confirm_template: not from the website' using errcode = '42501';
  end if;
  return (select jsonb_build_object('provider_ref', t.provider_ref, 'language', t.language, 'body', t.body)
            from public.message_templates t
           where t.key = 'confirm' and t.channel = p_channel and t.status = 'approved' and t.language in (p_locale, 'en')
           order by (t.language = p_locale) desc limit 1);
end $$;

-- 4. Events --------------------------------------------------------------------

alter table public.notification_events add column matched_at timestamptz;

-- At most one unsent event per scheme, so several edits before the next run make one alert.
create unique index notification_events_pending on public.notification_events (scheme_id) where matched_at is null;

create function app.queue_scheme_event(p_scheme uuid, p_kind text, p_payload jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_events as e (scheme_id, kind, payload) values (p_scheme, p_kind, p_payload)
  on conflict (scheme_id) where matched_at is null do update
     -- "changed" never hides a waiting "opened", "closing" or "shut".
     set kind = case excluded.kind when 'scheme_changed' then e.kind else excluded.kind end,
         payload = case excluded.kind when 'scheme_changed' then e.payload else excluded.payload end,
         created_at = now()
$$;

-- Wording edits (title, summary) and source details are not news; facts are.
create function app.scheme_alert_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_last text;
begin
  if not new.is_published then return null; end if;
  if old.is_published then
    if new.status = 'open' and old.status in ('soon', 'shut') then
      perform app.queue_scheme_event(new.id, 'scheme_opened');
    elsif new.status = 'shut' and old.status <> 'shut' then
      perform app.queue_scheme_event(new.id, 'scheme_shut');
    elsif (new.status, new.state, new.category, new.fields, new.closes_on)
          is distinct from (old.status, old.state, old.category, old.fields, old.closes_on) then
      perform app.queue_scheme_event(new.id, 'scheme_changed');
    end if;
    return null;
  end if;
  -- Published now. Withdrawing and publishing again is news only if it reopened or shut meanwhile.
  select e.kind into v_last from public.notification_events e
   where e.scheme_id = new.id and e.kind in ('scheme_opened', 'scheme_shut') order by e.created_at desc limit 1;
  if new.status = 'open' and (old.published_at is null or v_last = 'scheme_shut') then
    perform app.queue_scheme_event(new.id, 'scheme_opened');
  elsif new.status = 'shut' and v_last = 'scheme_opened' then
    perform app.queue_scheme_event(new.id, 'scheme_shut');
  end if;
  return null;
end $$;
create trigger schemes_alert_event after update on public.schemes
  for each row execute function app.scheme_alert_event();

create function app.scheme_tranche_alert_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_scheme uuid := (coalesce(new, old)).scheme_id;
begin
  if exists (select 1 from public.schemes s where s.id = v_scheme and s.is_published) then
    perform app.queue_scheme_event(v_scheme, 'scheme_changed');
  end if;
  return null;
end $$;
create trigger scheme_tranches_alert_event after insert or update or delete on public.scheme_tranches
  for each row execute function app.scheme_tranche_alert_event();

-- 5. Outbox --------------------------------------------------------------------

-- 'sending' is written before the provider is called. If the worker dies in
-- between, nobody can tell whether the message left, so it is never sent again:
-- a lost alert is better than a repeated one. Only a clear refusal is retried.
alter table public.outbox
  add column claimed_at timestamptz,
  drop constraint outbox_status_check,
  add constraint outbox_status_check check (status in ('pending', 'sending', 'accepted', 'failed', 'skipped')),
  -- Deletion on request must still work once someone has been sent an alert.
  drop constraint outbox_subscription_id_fkey,
  add constraint outbox_subscription_id_fkey foreign key (subscription_id)
    references public.alert_subscriptions (id) on delete cascade;
create index outbox_waiting on public.outbox (status, created_at) where status in ('pending', 'sending');

create function app.alerts_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from public.feature_flags f where f.key = 'outbound_alerts'), false)
$$;

-- One worker run, part 1: closing-soon events, then every waiting event becomes
-- one outbox row per matching confirmed subscriber. One transaction, so a crash
-- leaves nothing half matched. Returns the rows added.
create function public.queue_alerts() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_added int;
begin
  if not app.alerts_enabled() then return 0; end if;
  -- Two overlapping runs must not both find the same closing date unannounced.
  perform pg_advisory_xact_lock(hashtext('queue_alerts'));

  update public.outbox set status = 'failed', last_error = 'outcome unknown, not sent again'
   where status = 'sending' and claimed_at < now() - interval '1 hour';

  -- Once per scheme and closing date.
  perform app.queue_scheme_event(s.id, 'scheme_closing', jsonb_build_object('closes_on', s.closes_on))
     from public.schemes s
    where s.is_published and s.status in ('open', 'changed') and s.closes_on between v_today and v_today + 7
      and not exists (select 1 from public.notification_events e
                       where e.scheme_id = s.id and e.kind = 'scheme_closing' and e.payload ->> 'closes_on' = s.closes_on::text);

  with due as (
    update public.notification_events e set matched_at = now() where e.matched_at is null returning e.*
  )
  insert into public.outbox (event_id, subscription_id, channel)
  select d.id, a.id, a.channel
    from due d
    join public.schemes s on s.id = d.scheme_id
    join public.alert_subscriptions a
      on a.double_opt_in_confirmed and a.unsubscribed_at is null
     -- No choice means everything.
     and (a.states = '{}' or s.state = any (a.states))
     and (a.categories = '{}' or s.category = any (a.categories))
     -- The public lists' women-first rule, and nothing that stopped being true or
     -- waited through a long switched-off spell.
   where s.is_published and s.women_relevance in ('women_only', 'women_priority')
     and d.created_at > now() - interval '7 days'
     and case d.kind when 'scheme_opened' then s.status = 'open'
                     when 'scheme_shut' then s.status = 'shut'
                     when 'scheme_closing' then s.status in ('open', 'changed') and s.closes_on >= v_today
                     else true end
  on conflict (event_id, subscription_id, channel) do nothing;
  get diagnostics v_added = row_count;
  return v_added;
end $$;

-- Part 2: take a few rows for sending. The switch and the subscription are read
-- again here, so turning alerts off or unsubscribing works in the middle of a run.
create function public.claim_alerts(p_limit int) returns table (
  id uuid, channel public.alert_channel, address text, locale public.locale, unsubscribe_token_hash text,
  attempts int, kind text, title text, slug text, closes_on date)
language plpgsql security definer set search_path = '' as $$
begin
  if not app.alerts_enabled() then return; end if;

  update public.outbox o set status = 'skipped', last_error = 'unsubscribed or scheme withdrawn'
    from public.notification_events e, public.schemes s, public.alert_subscriptions a
   where o.status = 'pending' and e.id = o.event_id and s.id = e.scheme_id and a.id = o.subscription_id
     and (a.unsubscribed_at is not null or not a.double_opt_in_confirmed or not s.is_published);

  return query
  with picked as (
    select o.id as oid from public.outbox o
     -- A refused message waits for a later run, not the next loop of this one.
     where o.status = 'pending' and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
     order by o.created_at limit p_limit for update skip locked
  ), claimed as (
    update public.outbox o set status = 'sending', attempts = o.attempts + 1, claimed_at = now()
      from picked where o.id = picked.oid
    returning o.id as oid, o.event_id, o.subscription_id, o.attempts as tries
  )
  select c.oid, a.channel, a.address, a.locale, a.unsubscribe_token_hash, c.tries, e.kind,
         coalesce(t.title, s.title), s.slug, s.closes_on
    from claimed c
    join public.notification_events e on e.id = c.event_id
    join public.schemes s on s.id = e.scheme_id
    join public.alert_subscriptions a on a.id = c.subscription_id
    left join public.scheme_translations t on t.scheme_id = s.id and t.locale = a.locale and t.status = 'published';
end $$;

-- Who may call what. Visitors present a token or the website its secret; the
-- engine belongs to the background service alone.
do $$
declare f text;
begin
  foreach f in array array[
    'public.request_newsletter(jsonb)', 'public.request_alerts(jsonb)', 'public.unsubscribe_alerts(text)',
    'public.subscription_preferences(text)', 'public.set_newsletter_segment(text, public.enquiry_type)',
    'public.set_alert_choices(text, public.alert_channel, text[], text[])',
    'public.confirm_template(public.alert_channel, public.locale)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  foreach f in array array['public.queue_alerts()', 'public.claim_alerts(int)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  foreach f in array array['app.queue_scheme_event(uuid, text, jsonb)', 'app.scheme_alert_event()',
                           'app.scheme_tranche_alert_event()', 'app.alerts_enabled()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
