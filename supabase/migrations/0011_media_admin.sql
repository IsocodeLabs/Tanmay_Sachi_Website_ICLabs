-- 0011 Media administration (TDD §9.3). The admin reaches the database
-- through the Data API, which exposes only `public`, so the withdrawal from
-- 0008 gets a public wrapper with the caller's rights.

create function public.withdraw_media_consent(p_media uuid)
returns table (entity_type text, entity_id uuid, slot text)
language sql set search_path = '' as $$
  select * from app.withdraw_media_consent(p_media)
$$;

revoke all on function public.withdraw_media_consent(uuid) from public, anon;
grant execute on function public.withdraw_media_consent(uuid) to authenticated;
