-- 0018 Visitor forms only through the website.
-- The public key is public, so anyone could insert straight into the visitor
-- form tables and skip the website's honeypot, fill-time check and rate limit.
-- Now a visitor-form insert, and a rate-limit hit, needs the website's form
-- secret in the `x-form-secret` request header. Only a SHA-256 of the secret is
-- stored here; the secret itself lives in the web service's FORM_SECRET.
-- shortcut: FORM_SECRET is a plain Cloud Run env var on dev/test; move it to Secret Manager before go-live.

create table app.form_secrets (
  secret_hash text primary key check (secret_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
revoke all on app.form_secrets from public, anon, authenticated;

-- More than one row may exist while a secret is rotated.
create function public.from_website() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.form_secrets s
     where s.secret_hash = encode(sha256(convert_to(coalesce(
             nullif(current_setting('request.headers', true), '')::json ->> 'x-form-secret', ''), 'UTF8')), 'hex'))
$$;
revoke all on function public.from_website() from public;
grant execute on function public.from_website() to anon, authenticated;

alter policy leads_visitor_insert on public.leads
  with check (status = 'new' and assigned_owner is null and public.from_website());
alter policy newsletter_subscribers_visitor_insert on public.newsletter_subscribers
  with check (confirmed_at is null and unsubscribed_at is null and public.from_website());
alter policy alert_subscriptions_visitor_insert on public.alert_subscriptions
  with check (not double_opt_in_confirmed and confirmed_at is null and public.from_website());
alter policy donation_intents_visitor_insert on public.donation_intents
  with check (public.from_website());
alter policy article_feedback_visitor_insert on public.article_feedback
  with check (exists (select 1 from public.articles_public a where a.id = article_id) and public.from_website());

-- The counter, too: without the secret nobody can pad another visitor's count.
create or replace function public.bump_rate_limit(p_bucket text, p_key_hash text, p_window_seconds int, p_max int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz;
  v_hits int;
begin
  if not public.from_website() then
    raise exception 'bump_rate_limit: not from the website' using errcode = '42501';
  end if;
  if p_bucket is null or p_bucket !~ '^[a-z_]{1,40}$'
     or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
     or p_window_seconds is null or p_window_seconds not between 1 and 86400
     or p_max is null or p_max < 1 then
    raise exception 'bump_rate_limit: bad arguments' using errcode = '22023';
  end if;

  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits as r (bucket, key_hash, window_start)
  values (p_bucket, p_key_hash, v_start)
  on conflict (bucket, key_hash, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  delete from public.rate_limits where window_start < now() - interval '2 days';
  return v_hits <= p_max;
end $$;
