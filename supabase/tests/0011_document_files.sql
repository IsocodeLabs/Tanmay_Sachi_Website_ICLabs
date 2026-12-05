-- Document PDFs (0019): publishing needs a file, the path must be a PDF object
-- name, and visitors see only published documents with a file.
-- Runs as the table owner then the anonymous role, in a transaction; rolls back.

begin;

do $$
begin
  begin
    insert into public.documents (kind, title, is_published) values ('policy', '{"en": "No file"}', true);
    raise exception 'document files test failed: published without a file';
  exception when check_violation then null;
  end;
  begin
    insert into public.documents (kind, title, file_path) values ('policy', '{"en": "Bad"}', '../secret.pdf');
    raise exception 'document files test failed: bad file path accepted';
  exception when check_violation then null;
  end;
  insert into public.documents (kind, title, file_path, is_published)
  values ('policy', '{"en": "Shown"}', '00000000-0000-4000-8000-000000000d19.pdf', true),
         ('policy', '{"en": "Draft"}', '00000000-0000-4000-8000-000000000d20.pdf', false);
end $$;

set local role anon;
do $$
begin
  if (select count(*) from public.documents_public where title ->> 'en' in ('Shown', 'Draft')) <> 1
     or not exists (select 1 from public.documents_public where file_path = '00000000-0000-4000-8000-000000000d19.pdf') then
    raise exception 'document files test failed: visitors see drafts or miss the published file';
  end if;
end $$;

reset role;
select 'document files: pass' as result;

rollback;
