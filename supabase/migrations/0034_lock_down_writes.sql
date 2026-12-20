-- 0034 Closes write paths around row-level security (security review, 2026-12-20).

-- Supabase's default privileges hand signed-in accounts every right on new views
-- as well as tables. These views run as their owner, so a write through one would
-- skip row-level security, two-step sign-in and roles. tests/0001 fails if a later view reopens this.
do $$
declare v text;
begin
  for v in select c.relname from pg_catalog.pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'v' loop
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from anon, authenticated', v);
  end loop;
end $$;

-- Withdrawing consent is an administrator's decision (0015), so undoing or erasing
-- the record is too. Staff still add consents.
drop policy media_consents_update on public.media_consents;
create policy media_consents_update on public.media_consents
  for update to authenticated using (app.is_admin()) with check (app.is_admin());
drop policy media_consents_delete on public.media_consents;
create policy media_consents_delete on public.media_consents for delete to authenticated using (app.is_admin());

-- A donor's PAN is never stored. No code ever wrote these columns; stop if something did.
do $$ begin
  if exists (select 1 from public.donation_intents where pan_ciphertext is not null) then
    raise exception 'donation_intents holds PAN data; decide what to do with it before running 0034';
  end if;
end $$;
alter table public.donation_intents drop column pan_ciphertext, drop column pan_key_version;

-- The official page link is shown to visitors, so only a web address will do.
alter table public.schemes add constraint source_url_is_web check (source_url ~* '^https?://');
