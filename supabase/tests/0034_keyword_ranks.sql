-- 0044: no paid lookup without the switch, a limit and room under it; one per keyword and
-- week; unknown outcomes count as spent; one run at a time; only an administrator sets the
-- limit; visitors see nothing. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000034a1', 'admin34@example.invalid'),
  ('00000000-0000-4000-8000-0000000034e1', 'editor34@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000034a1', 'admin34@example.invalid', 'Admin 34', 'administrator', true),
  ('00000000-0000-4000-8000-0000000034e1', 'editor34@example.invalid', 'Editor 34', 'editor', true);

-- An editor lists keywords, but cannot spend, set the limit or touch the results.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000034e1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
insert into public.rank_keywords (id, keyword, locale) values
  ('00000000-0000-4000-8000-000000003401', 'women loan', 'en'),
  ('00000000-0000-4000-8000-000000003402', 'women loan', 'hi'),
  ('00000000-0000-4000-8000-000000003403', 'women training', 'en');
do $$
declare bad text;
begin
  foreach bad in array array['x', '', ' padded', 'site:example.org', E'two\nlines', E'\u0930\u094B\u095B\u0917\u093E\u0930', repeat('a', 101)] loop
    begin
      insert into public.rank_keywords (keyword, locale) values (bad, 'en');
      raise exception 'TEST keyword accepted: %', bad;
    exception when check_violation then null;
    end;
  end loop;
  begin
    insert into public.rank_keywords (keyword, locale) values ('Women LOAN', 'en');
    raise exception 'TEST the same keyword was listed twice';
  exception when unique_violation then null;
  end;
  begin
    insert into public.rank_lookups (keyword_id, depth, expected_cost_usd) values ('00000000-0000-4000-8000-000000003401', 30, 0.01);
    raise exception 'TEST staff made a lookup';
  exception when insufficient_privilege or sqlstate 'TM044' then null;
  end;
  begin
    insert into public.site_settings (key, value) values ('rank_monthly_limit_usd', '5');
    raise exception 'TEST an editor set the limit';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000034a1', true);
do $$
declare bad jsonb;
begin
  foreach bad in array array['"5"', '-1', '1001', 'null', '{}', 'true']::jsonb[] loop
    begin
      insert into public.site_settings (key, value) values ('rank_monthly_limit_usd', bad);
      raise exception 'TEST limit accepted: %', bad;
    exception when check_violation then null;
    end;
  end loop;
end $$;
-- Any other setting is left alone.
insert into public.site_settings (key, value) values ('t34', '"text"');
reset role;

-- The background service from here on.
set local role service_role;
create function pg_temp.look(p_keyword int, p_price numeric default 0.01) returns uuid language sql as $$
  insert into public.rank_lookups (keyword_id, depth, expected_cost_usd)
  values (('00000000-0000-4000-8000-00000000340' || p_keyword)::uuid, 30, p_price) returning id
$$;
create function pg_temp.refused(p_keyword int, p_why text) returns void language plpgsql as $$
begin
  perform pg_temp.look(p_keyword);
  raise exception 'TEST lookup accepted, expected: %', p_why;
exception when sqlstate 'TM044' then
  if sqlerrm not like p_why then raise exception 'TEST refused for another reason: %', sqlerrm; end if;
end $$;

do $$
declare
  v_id uuid;
  c record;
begin
  if (select enabled from public.feature_flags where key = 'rank_tracking') then raise exception 'TEST the switch starts on'; end if;
  perform pg_temp.refused(1, '%switched off%');
  update public.feature_flags set enabled = true where key = 'rank_tracking';
  perform pg_temp.refused(1, 'No monthly%');
  insert into public.site_settings (key, value) values ('rank_monthly_limit_usd', '0');
  perform pg_temp.refused(1, '%limit is reached%');
  update public.site_settings set value = '0.05' where key = 'rank_monthly_limit_usd';

  -- No answer yet: counted at the expected price.
  v_id := pg_temp.look(1);
  select * into c from public.rank_costs();
  if c.spent_usd <> 0.01 or c.last_price_usd is not null then raise exception 'TEST wrong costs: %', c; end if;
  -- The real cost replaces it, and is what the next one is expected to cost, whatever the caller says.
  update public.rank_lookups set cost_usd = 0.03, task_id = 't1' where id = v_id;
  select * into c from public.rank_costs();
  if c.spent_usd <> 0.03 or c.last_price_usd <> 0.03 then raise exception 'TEST wrong costs: %', c; end if;
  perform pg_temp.refused(2, '%limit is reached%');
  update public.site_settings set value = '0.06' where key = 'rank_monthly_limit_usd';
  v_id := pg_temp.look(2); -- exactly up to the limit
  if (select expected_cost_usd from public.rank_lookups where id = v_id) <> 0.03 then raise exception 'TEST the last price was not used'; end if;
  perform pg_temp.refused(3, '%limit is reached%');

  -- Never twice in a week, also when the caller names another week, and also with the limit used up.
  begin
    insert into public.rank_lookups (keyword_id, week, depth, expected_cost_usd)
      values ('00000000-0000-4000-8000-000000003401', '2020-01-06', 30, 0.01);
    raise exception 'TEST a second lookup in the same week';
  exception when unique_violation then null;
  end;

  -- Last month's lookups are not this month's money, and a new week may be looked up again.
  update public.rank_lookups set requested_at = now() - interval '40 days', week = week - 42;
  if (select spent_usd from public.rank_costs()) <> 0 then raise exception 'TEST last month counts'; end if;
  v_id := pg_temp.look(1);

  -- A finished lookup has a date; a position has an address.
  begin
    update public.rank_lookups set status = 'done' where id = v_id;
    raise exception 'TEST done without a date';
  exception when check_violation then null;
  end;
  begin
    update public.rank_lookups set position = 4 where id = v_id;
    raise exception 'TEST a position without an address';
  exception when check_violation then null;
  end;

  -- What was spent cannot disappear with its keyword.
  begin
    delete from public.rank_keywords where id = '00000000-0000-4000-8000-000000003401';
    raise exception 'TEST a keyword with lookups was deleted';
  exception when foreign_key_violation then null;
  end;

  -- One run at a time; other jobs are free to overlap.
  insert into public.job_runs (job) values ('ranks'), ('links'), ('links');
  begin
    insert into public.job_runs (job) values ('ranks');
    raise exception 'TEST two ranks runs at once';
  exception when unique_violation then null;
  end;
  update public.job_runs set status = 'succeeded' where job = 'ranks';
  insert into public.job_runs (job) values ('ranks');
end $$;
reset role;

-- Staff read the results and the costs, and cannot change them.
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.rank_lookups) <> 3 then raise exception 'TEST staff cannot read the lookups'; end if;
  perform public.rank_costs();
  update public.rank_lookups set cost_usd = 0;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST staff changed a cost'; end if;
  delete from public.rank_lookups;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST staff deleted lookups'; end if;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform 1 from public.rank_keywords;
    raise exception 'TEST visitors read the keywords';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.rank_costs();
    raise exception 'TEST visitors read the costs';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'keyword ranks: pass' as result;

rollback;
