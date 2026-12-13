-- A published question shows its answer; a draft's stays private; a Hindi-only or empty answer is refused.
begin;
insert into public.curated_questions (id, question, position, is_published, answer) values
  ('00000000-0000-4000-8000-000000003201', '{"en": "Live?"}', 1, true, '{"en": "Yes."}'),
  ('00000000-0000-4000-8000-000000003202', '{"en": "Draft?"}', 2, false, '{"en": "Secret."}');
do $$
declare bad jsonb;
begin
  foreach bad in array array['{"hi": "x"}', '{"en": ""}', '"text"', '{"en": "x", "hi": ""}']::jsonb[] loop
    begin
      update public.curated_questions set answer = bad where id = '00000000-0000-4000-8000-000000003201';
      raise exception 'answer test failed: % was accepted', bad;
    exception when check_violation then null;
    end;
  end loop;
end $$;
set local role anon;
do $$
begin
  if (select answer ->> 'en' from public.curated_questions_public where id = '00000000-0000-4000-8000-000000003201') is distinct from 'Yes.'
     or exists (select 1 from public.curated_questions_public where id = '00000000-0000-4000-8000-000000003202') then
    raise exception 'answer test failed: anon sees the wrong answers';
  end if;
end $$;
reset role;
rollback;
