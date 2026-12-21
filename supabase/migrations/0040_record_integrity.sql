-- 0040 Records that cannot be erased or signed for someone else (security review, 2026-12-21). Changes no row.

-- Deleting a picture's row took its consent records with it, past the administrator-only
-- rule of 0034 (a cascade does not apply row-level security). They now have to go first.
alter table public.media_consents
  drop constraint media_consents_media_id_fkey,
  add constraint media_consents_media_id_fkey foreign key (media_id) references public.media (id) on delete restrict;

-- A history entry is written by the person signed in, now. The background service is not bound by policies.
alter policy scheme_revisions_insert on public.scheme_revisions
  with check (app.is_staff() and reviewer = auth.uid() and created_at = now());
alter policy project_objective_additions_insert on public.project_objective_additions
  with check (app.is_staff() and added_by = auth.uid() and added_at = now());

-- "Checked on this date by this person" is always the person signed in and the database's own clock.
create function app.stamp_verification() returns trigger
language plpgsql set search_path = '' as $$
declare
  who text := tg_argv[0]; -- the column that names the person
begin
  if auth.uid() is not null and new.verified_at is not null
     and (tg_op = 'INSERT' or new.verified_at is distinct from old.verified_at
          or to_jsonb(new) -> who is distinct from to_jsonb(old) -> who) then
    new := jsonb_populate_record(new, jsonb_build_object('verified_at', now(), who, auth.uid()));
  end if;
  return new;
end $$;
revoke all on function app.stamp_verification() from public, anon, authenticated;
create trigger schemes_stamp_verification before insert or update on public.schemes
  for each row execute function app.stamp_verification('verifying_editor');
create trigger metrics_stamp_verification before insert or update on public.metrics
  for each row execute function app.stamp_verification('verified_by');

-- As for schemes in 0034: these links are shown to visitors, so only a web address will do.
alter table public.attributions add constraint source_url_is_web check (source_url ~* '^https?://');
alter table public.metrics add constraint source_url_is_web check (source_url ~* '^https?://');

-- A failed payment kept the giver's details from being deleted on request. The event stays, without
-- the link; details behind a recorded gift are still refused (donations.intent_id).
alter table public.razorpay_events
  drop constraint razorpay_events_intent_id_fkey,
  add constraint razorpay_events_intent_id_fkey foreign key (intent_id) references public.donation_intents (id) on delete set null;
