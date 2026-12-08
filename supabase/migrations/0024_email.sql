-- 0024 Email: one-click newsletter unsubscribe (WP4, RFC 8058).
-- The unsubscribe token is an HMAC of the address made by the website with its
-- server-only UNSUBSCRIBE_SECRET; only its SHA-256 is stored here. Rows added
-- before this migration have no hash and are unsubscribed by hand from admin.

alter table public.newsletter_subscribers
  add column unsubscribe_token_hash text unique check (unsubscribe_token_hash ~ '^[0-9a-f]{64}$');

grant insert (unsubscribe_token_hash) on public.newsletter_subscribers to anon;

-- Like confirm_subscription: touches only the row matching the presented token.
-- Repeating it is harmless and keeps the first unsubscribe time.
create function public.unsubscribe_newsletter(p_token_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers
     set unsubscribed_at = coalesce(unsubscribed_at, now())
   where unsubscribe_token_hash = p_token_hash;
  return found;
end $$;

revoke all on function public.unsubscribe_newsletter(text) from public;
grant execute on function public.unsubscribe_newsletter(text) to anon, authenticated;
