-- 0014 Visitor forms (task A3): a per-visitor rate limit the website can call
-- with the public key, and where a gift should go on the Give form.

-- Counts one hit for (bucket, key_hash) in the current fixed window and says
-- whether it is still within p_max. The key is a SHA-256 hex digest made by the
-- website, so no raw IP address or other identifier is ever stored (§12). The
-- table itself stays closed to everyone (0006); only this function touches it.
create function public.bump_rate_limit(p_bucket text, p_key_hash text, p_window_seconds int, p_max int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz;
  v_hits int;
begin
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

  -- Windows are at most a day long, so anything older is finished with.
  delete from public.rate_limits where window_start < now() - interval '2 days';
  return v_hits <= p_max;
end $$;

revoke all on function public.bump_rate_limit(text, text, int, int) from public;
grant execute on function public.bump_rate_limit(text, text, int, int) to anon, authenticated;

-- "Where should it go?" on the Give form. A project is chosen later by staff
-- when the visitor picks "a specific project" (the form has no project list).
alter table public.donation_intents
  add column designation text not null default 'most_needed'
  check (designation in ('most_needed', 'womens_independence', 'learning', 'skills', 'specific_project'));

grant insert (designation) on public.donation_intents to anon;
