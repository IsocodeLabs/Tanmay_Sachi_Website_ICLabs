-- 0020 Storage for document PDFs (0019). Needs the Supabase `storage` schema,
-- so the PGlite harness skips this file (it ends in _storage.sql).
-- shortcut: the bucket is public, so a draft's PDF is reachable by anyone who has its random URL; upload to a private bucket and copy on publish if drafts must stay secret.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('documents-public', 'documents-public', true, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy documents_public_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents-public' and app.staff_role() is not null);

create policy documents_public_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents-public' and app.staff_role() is not null);

-- Storage reads the object before deleting it, so staff need select too.
create policy documents_public_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'documents-public' and app.staff_role() is not null);
