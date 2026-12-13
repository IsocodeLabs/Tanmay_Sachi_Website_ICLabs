-- 0029 Callback requests (WP23, Agreement 3.7). A callback is a lead with a
-- preferred time, so it reuses the enquiry screen, deletion and retention.
-- The short form asks for no message, so message may now be empty, but only on
-- a callback; an ordinary enquiry still needs one, and a callback needs a phone.

alter table public.leads
  add column callback_time text check (callback_time in ('any', 'morning', 'afternoon', 'evening')),
  alter column message drop not null,
  add constraint message_unless_callback check (message is not null or callback_time is not null),
  -- coalesce: a null phone would make the check null, which Postgres accepts.
  add constraint callback_has_phone check (callback_time is null or coalesce(length(btrim(phone)), 0) > 0);

comment on column public.leads.callback_time is 'Set only on callback requests: when the person would like to be called. Null = ordinary enquiry.';

-- The visitor-insert policy (0018) already covers the row; this is one more column.
grant insert (callback_time) on public.leads to anon;
