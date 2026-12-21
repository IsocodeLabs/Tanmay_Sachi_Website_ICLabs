-- One-click unsubscribe (0024): a visitor may store the token hash, and the
-- matching token unsubscribes exactly that row; a wrong one changes nothing.
-- Runs as the anonymous role, in a transaction; rolls back.

begin;

insert into app.form_secrets (secret_hash) values (encode(sha256(convert_to('test-secret', 'UTF8')), 'hex'));
set local role anon;
select set_config('request.headers', '{"x-form-secret": "test-secret"}', true);

insert into public.newsletter_subscribers (email, locale, consent_notice_version, confirm_token_hash, token_expires_at, unsubscribe_token_hash)
values ('a@example.invalid', 'en', 'test', repeat('c', 64), now() + interval '1 day', repeat('a', 64)),
       ('b@example.invalid', 'en', 'test', repeat('d', 64), now() + interval '1 day', repeat('b', 64));

do $$
begin
  if public.unsubscribe_newsletter(repeat('e', 64)) then
    raise exception 'email test failed: an unknown token unsubscribed someone';
  end if;
  if not public.unsubscribe_newsletter(repeat('a', 64)) then
    raise exception 'email test failed: the right token did not unsubscribe';
  end if;
  if not public.unsubscribe_newsletter(repeat('a', 64)) then
    raise exception 'email test failed: a repeated unsubscribe was refused';
  end if;
end $$;

reset role;

do $$
begin
  if (select count(*) from public.newsletter_subscribers where unsubscribed_at is not null and email like '%@example.invalid') <> 1
     or (select unsubscribed_at from public.newsletter_subscribers where email = 'b@example.invalid') is not null then
    raise exception 'email test failed: unsubscribe touched the wrong rows';
  end if;
end $$;

select 'email unsubscribe: pass' as result;

rollback;
