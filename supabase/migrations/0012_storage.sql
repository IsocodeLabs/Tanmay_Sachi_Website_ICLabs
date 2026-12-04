-- 0012 Storage for the media library (task 1 Stage 1 item 8, TDD §9.3).
-- Needs the Supabase `storage` schema, so the PGlite harness skips this file
-- (it ends in _storage.sql); it is verified against a real Supabase instance.
--
-- media-private: uploads (re-encoded originals). Staff only.
-- media-public:  published variants. A file may be written here only when a
--                media row with consent held claims its path, so an image is
--                physically absent from the public store until consent exists.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media-private', 'media-private', false, 10485760, array['image/webp']),
  ('media-public', 'media-public', true, 10485760, array['image/webp'])
on conflict (id) do nothing;

create policy media_private_staff on storage.objects for all to authenticated
  using (bucket_id = 'media-private' and app.staff_role() is not null)
  with check (bucket_id = 'media-private' and app.staff_role() is not null);

create policy media_public_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'media-public' and app.staff_role() is not null);

create policy media_public_insert_with_consent on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media-public'
    and app.staff_role() is not null
    and exists (select 1 from public.media m
                 where m.consent_status = 'held'
                   and m.public_path is not null
                   and name like m.public_path || '/%'));

create policy media_public_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media-public' and app.staff_role() is not null);
