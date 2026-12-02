-- 0009 The admin reads a project's raised figure through the Data API, which
-- exposes only the public schema. Same rights as the caller, so only roles
-- that can read donations see a non-zero figure; visitors cannot call it.

create function public.project_raised_paise(p_project uuid) returns bigint
language sql stable set search_path = '' as $$
  select app.project_raised_paise(p_project)
$$;

revoke all on function public.project_raised_paise(uuid) from public, anon;
grant execute on function public.project_raised_paise(uuid) to authenticated;
