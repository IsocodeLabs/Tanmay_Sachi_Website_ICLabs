-- 0044 Keyword ranks (Agreement 3.5): the search words staff follow, one paid lookup per
-- word and week made by the worker's `ranks` command, a monthly spending limit, and an
-- off switch. Changes no existing row.

create table public.rank_keywords (
  id uuid primary key default gen_random_uuid(),
  -- No colon: the provider charges five times the price for "site:" and similar words.
  -- One spelling of each letter: Hindi's dotted letters have two that look the same, and both would be paid for.
  keyword text not null check (keyword = btrim(keyword) and length(keyword) between 2 and 100
                               and keyword !~ '[:[:cntrl:]]' and keyword is nfc normalized),
  locale public.locale not null,
  -- Switched off rather than deleted once it was looked up, so that what it cost stays counted.
  is_active boolean not null default true,
  created_by uuid references public.admin_users (id),
  created_at timestamptz not null default now()
);
create unique index rank_keywords_once on public.rank_keywords (locale, lower(keyword));

-- One row per paid request, written before the request is made. A request whose outcome
-- nobody knows has no cost_usd, and counts at the price that was expected.
create table public.rank_lookups (
  id uuid primary key default gen_random_uuid(),
  keyword_id uuid not null references public.rank_keywords (id),
  week date not null,
  status text not null default 'requested' check (status in ('requested', 'done', 'failed')),
  -- How many results were asked for: no position means "not among the first `depth`".
  depth int not null check (depth > 0),
  task_id text unique,
  expected_cost_usd numeric(10, 5) not null check (expected_cost_usd > 0),
  cost_usd numeric(10, 5) check (cost_usd >= 0),
  position int check (position > 0),
  url text,
  error text,
  requested_at timestamptz not null default now(),
  checked_at timestamptz,
  constraint rank_lookups_once_a_week unique (keyword_id, week),
  constraint rank_lookups_done_has_a_date check (status <> 'done' or checked_at is not null),
  constraint rank_lookups_position_has_an_address check ((position is null) = (url is null))
);

select app.secure_table('public.rank_keywords', 'staff', 'staff');
select app.secure_table('public.rank_lookups', 'staff', 'none');
revoke all on public.rank_keywords, public.rank_lookups from anon;
grant all on public.rank_keywords, public.rank_lookups to authenticated, service_role;

insert into public.feature_flags (key, enabled, note) values
  ('rank_tracking', false, 'Weekly paid lookup of keyword positions in Google')
on conflict (key) do nothing;

-- The limit is a site setting, which only administrators may write (0006).
alter table public.site_settings add constraint site_settings_rank_limit_is_an_amount check (
  case when key <> 'rank_monthly_limit_usd' then true
       when jsonb_typeof(value) <> 'number' then false
       else (value #>> '{}')::numeric between 0 and 1000 end);

-- What this month (Indian time) has cost, and the last price paid. The admin shows these
-- two figures and the rule below spends by them.
create function public.rank_costs(out spent_usd numeric, out last_price_usd numeric)
language sql stable security invoker set search_path = '' as $$
  select (select coalesce(sum(coalesce(l.cost_usd, l.expected_cost_usd)), 0) from public.rank_lookups l
           where l.requested_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
         (select l.cost_usd from public.rank_lookups l where l.cost_usd > 0 order by l.requested_at desc limit 1)
$$;
revoke all on function public.rank_costs() from public, anon;
grant execute on function public.rank_costs() to authenticated, service_role;

-- No lookup is recorded, and so none is made, while the switch is off, without a limit, or
-- beyond the limit. The worker shows these messages to staff as they are.
create function app.check_rank_lookup() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_limit numeric;
  c record;
begin
  -- One at a time, so two requests cannot both take the last of the money.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.rank_lookups'));
  new.requested_at := now();
  new.week := date_trunc('week', now() at time zone 'Asia/Kolkata')::date;
  -- Paid for this week already: the unique constraint refuses it, whatever the limit says.
  if exists (select 1 from public.rank_lookups l where l.keyword_id = new.keyword_id and l.week = new.week) then
    return new;
  end if;
  if not coalesce((select f.enabled from public.feature_flags f where f.key = 'rank_tracking'), false) then
    raise exception using errcode = 'TM044', message = 'Keyword ranks are switched off in Settings.';
  end if;
  select (s.value #>> '{}')::numeric into v_limit from public.site_settings s where s.key = 'rank_monthly_limit_usd';
  if v_limit is null then
    raise exception using errcode = 'TM044', message = 'No monthly spending limit is set.';
  end if;
  select * into c from public.rank_costs();
  new.expected_cost_usd := coalesce(c.last_price_usd, new.expected_cost_usd);
  if c.spent_usd + coalesce(new.cost_usd, new.expected_cost_usd) > v_limit then
    raise exception using errcode = 'TM044', message = 'The monthly spending limit is reached.';
  end if;
  return new;
end $$;
revoke all on function app.check_rank_lookup() from public, anon, authenticated;
create trigger rank_lookups_check before insert on public.rank_lookups
  for each row execute function app.check_rank_lookup();

-- Two runs at once are refused: only one `ranks` run may be marked as running.
create unique index job_runs_one_ranks_run on public.job_runs (job) where job = 'ranks' and status = 'running';
