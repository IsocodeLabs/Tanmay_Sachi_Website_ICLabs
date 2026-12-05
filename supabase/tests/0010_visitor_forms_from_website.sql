-- Visitor forms only through the website (0018): without the form secret a
-- visitor cannot add a row or count a rate-limit hit; with it, they can.
-- Runs as the anonymous role, in a transaction; rolls back.

begin;

insert into app.form_secrets (secret_hash) values (encode(sha256(convert_to('test-secret', 'UTF8')), 'hex'));
set local role anon;

do $$
declare
  forms constant text[] := array[
    $i$insert into public.leads (source_page, locale, enquiry_type, name, email, message, consent_notice_version) values ('/en/contact', 'en', 'other', 'T', 't@example.invalid', 'hi', 'test')$i$,
    $i$insert into public.donation_intents (amount_paise, frequency, name, email, consent_notice_version, locale) values (100000, 'once', 'T', 't@example.invalid', 'test', 'en')$i$,
    $i$insert into public.newsletter_subscribers (email, locale, consent_notice_version, confirm_token_hash, token_expires_at) values ('t@example.invalid', 'en', 'test', repeat('c', 64), now() + interval '1 day')$i$];
  f text;
begin
  foreach f in array forms loop
    -- No header, then a wrong secret: refused.
    perform set_config('request.headers', '', true);
    begin
      execute f;
      raise exception 'visitor form test failed: insert without the secret allowed: %', left(f, 40);
    exception when insufficient_privilege then null;
    end;
    perform set_config('request.headers', '{"x-form-secret": "wrong"}', true);
    begin
      execute f;
      raise exception 'visitor form test failed: insert with a wrong secret allowed: %', left(f, 40);
    exception when insufficient_privilege then null;
    end;
    -- The website's secret: allowed.
    perform set_config('request.headers', '{"x-form-secret": "test-secret"}', true);
    execute f;
  end loop;

  perform set_config('request.headers', '', true);
  begin
    perform public.bump_rate_limit('test_form', repeat('a', 64), 3600, 2);
    raise exception 'visitor form test failed: rate limit counted without the secret';
  exception when insufficient_privilege then null;
  end;

  begin
    perform 1 from app.form_secrets;
    raise exception 'visitor form test failed: anon read the secret hashes';
  exception when insufficient_privilege or invalid_schema_name then null;
  end;
end $$;

reset role;
select 'visitor forms from website: pass' as result;

rollback;
