-- Visitor rate limit (0014): a visitor may count hits through the function, is
-- refused past the limit, cannot pass a raw identifier, and still cannot read
-- or change the counters. Runs as the anonymous role, in a transaction; rolls back.

begin;

-- The website sends its form secret (0018).
insert into app.form_secrets (secret_hash) values (encode(sha256(convert_to('test-secret', 'UTF8')), 'hex'));
select set_config('request.headers', '{"x-form-secret": "test-secret"}', true);

set local role anon;

do $$
declare
  k constant text := repeat('a', 64);
begin
  if not public.bump_rate_limit('test_form', k, 3600, 2) then
    raise exception 'rate limit test failed: first hit refused';
  end if;
  if not public.bump_rate_limit('test_form', k, 3600, 2) then
    raise exception 'rate limit test failed: second hit refused';
  end if;
  if public.bump_rate_limit('test_form', k, 3600, 2) then
    raise exception 'rate limit test failed: third hit allowed past a limit of two';
  end if;
  -- Someone else, or another form, has their own count.
  if not public.bump_rate_limit('test_form', repeat('b', 64), 3600, 2) then
    raise exception 'rate limit test failed: another visitor refused';
  end if;
  if not public.bump_rate_limit('other_form', k, 3600, 2) then
    raise exception 'rate limit test failed: another form refused';
  end if;

  -- Only a hash is accepted as the key, never an address.
  begin
    perform public.bump_rate_limit('test_form', '203.0.113.7', 3600, 2);
    raise exception 'rate limit test failed: raw IP accepted as key';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.bump_rate_limit('test_form', k, 0, 2);
    raise exception 'rate limit test failed: zero window accepted';
  exception when invalid_parameter_value then null;
  end;

  -- The counters stay out of reach.
  begin
    perform 1 from public.rate_limits;
    raise exception 'rate limit test failed: anon read rate_limits';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.rate_limits;
    raise exception 'rate limit test failed: anon cleared rate_limits';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The Give form's designation: allowed values only.
do $$
begin
  insert into public.donation_intents (amount_paise, frequency, name, email, consent_notice_version, locale, designation)
  values (250000, 'monthly', 'Test', 'test@example.invalid', 'test', 'en', 'learning');
  begin
    insert into public.donation_intents (amount_paise, frequency, name, email, consent_notice_version, locale, designation)
    values (250000, 'monthly', 'Test', 'test@example.invalid', 'test', 'en', 'anything');
    raise exception 'rate limit test failed: unknown designation accepted';
  exception when check_violation then null;
  end;
end $$;

reset role;
select 'rate limit: pass' as result;

rollback;
