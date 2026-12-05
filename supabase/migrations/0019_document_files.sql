-- 0019 Document files are PDFs (task3 1.3). Filings and reports are uploaded
-- straight into the `documents-public` bucket (0020) instead of being picked
-- from the image library; file_path is the object name in that bucket.

alter table public.documents add column file_path text
  check (file_path ~ '^[0-9a-f-]{36}\.pdf$');

alter table public.documents drop constraint published_has_file;
alter table public.documents add constraint published_has_file
  check (not is_published or file_path is not null);

create or replace view public.documents_public with (security_invoker = false) as
  select d.id, d.kind, d.title, d.period, d.file_path
    from public.documents d
   where d.is_published and d.file_path is not null;
