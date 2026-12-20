-- 0036: a gift made for a project counts for it and a visitor can name only a
-- published one; objectives stay closed after a withdrawal; and "where a picture
-- is used" comes from the places themselves. Runs in a transaction; rolls back.

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000026a1', 'admin26@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000026a1', 'admin26@example.invalid', 'Admin twenty-six', 'administrator', true);

-- Objectives --------------------------------------------------------------------

insert into public.projects (id, slug) values
  ('00000000-0000-4000-8000-0000000026b1', 'gift-live'),
  ('00000000-0000-4000-8000-0000000026b2', 'gift-draft'),
  ('00000000-0000-4000-8000-0000000026b3', 'gift-no-objectives');
insert into public.project_translations (project_id, locale, title, status, approved_by, approved_at) values
  ('00000000-0000-4000-8000-0000000026b1', 'en', 'Live', 'published', '00000000-0000-4000-8000-0000000026a1', now()),
  ('00000000-0000-4000-8000-0000000026b1', 'hi', 'Live (hi)', 'published', '00000000-0000-4000-8000-0000000026a1', now());
insert into public.project_objectives (project_id, body) values
  ('00000000-0000-4000-8000-0000000026b1', '{"en": "First"}'),
  ('00000000-0000-4000-8000-0000000026b1', '{"en": "Second"}');
insert into public.project_objectives (id, project_id, body)
  values ('00000000-0000-4000-8000-0000000026c1', '00000000-0000-4000-8000-0000000026b2', '{"en": "Elsewhere"}');

create function pg_temp.expect_closed(label text, stmt text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'objectives test failed: % was allowed', label;
exception when raise_exception then
  if sqlerrm not like 'This project has been published%' then raise; end if;
end $$;

-- Published and withdrawn by a plain update (b1, as any client could) and the way the admin does it, with a time (b3).
update public.projects set is_published = true where id = '00000000-0000-4000-8000-0000000026b1';
update public.projects set is_published = false where id = '00000000-0000-4000-8000-0000000026b1';
update public.projects set is_published = true, published_at = now() where id = '00000000-0000-4000-8000-0000000026b3';
update public.projects set is_published = false where id = '00000000-0000-4000-8000-0000000026b3';
select pg_temp.expect_closed('a new objective after a withdrawal',
  $q$insert into public.project_objectives (project_id, body) values ('00000000-0000-4000-8000-0000000026b1', '{"en": "Late"}')$q$);
select pg_temp.expect_closed('a first objective after a withdrawal',
  $q$insert into public.project_objectives (project_id, body) values ('00000000-0000-4000-8000-0000000026b3', '{"en": "Late"}')$q$);
select pg_temp.expect_closed('an objective moved into a withdrawn project',
  $q$update public.project_objectives set project_id = '00000000-0000-4000-8000-0000000026b1' where id = '00000000-0000-4000-8000-0000000026c1'$q$);

-- A dated addition is still recorded while withdrawn, and publishing again works.
insert into public.project_objective_additions (project_id, body, added_by)
  values ('00000000-0000-4000-8000-0000000026b1', '{"en": "Dated"}', '00000000-0000-4000-8000-0000000026a1');
update public.projects set is_published = true where id = '00000000-0000-4000-8000-0000000026b1';
do $$ begin
  if (select count(*) from public.project_objectives
       where project_id = '00000000-0000-4000-8000-0000000026b1' and locked_at is not null) <> 2 then
    raise exception 'objectives test failed: publishing again changed the list';
  end if;
end $$;

-- Gifts for a project --------------------------------------------------------------

insert into app.form_secrets (secret_hash) values (encode(sha256(convert_to('test-secret-26', 'UTF8')), 'hex'));
insert into app.razorpay_webhook_secrets (secret) values ('whsec_test_26');
select set_config('request.headers', '{"x-form-secret": "test-secret-26"}', true);

set local role anon;
insert into public.donation_intents (id, amount_paise, frequency, project_id, designation, name, email, consent_notice_version, locale) values
  ('00000000-0000-4000-8000-0000000026d1', 250000, 'once', '00000000-0000-4000-8000-0000000026b1', 'specific_project', 'T', 't@example.invalid', 'test', 'en'),
  ('00000000-0000-4000-8000-0000000026d2', 100000, 'once', null, 'most_needed', 'T', 't@example.invalid', 'test', 'en');
do $$ begin
  begin
    insert into public.donation_intents (amount_paise, frequency, project_id, name, email, consent_notice_version, locale)
      values (100, 'once', '00000000-0000-4000-8000-0000000026b2', 'T', 't@example.invalid', 'test', 'en');
    raise exception 'gifts test failed: a gift named an unpublished project';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.donation_intents;
    raise exception 'gifts test failed: anon read intents';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

create temp table bodies (body text);
insert into bodies values
  ('{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_26a","amount":250000,"notes":{"intent_id":"00000000-0000-4000-8000-0000000026d1"}}}}}'),
  ('{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_26b","amount":100000,"notes":{"intent_id":"00000000-0000-4000-8000-0000000026d2"}}}}}');
do $$
declare b text;
begin
  for b in select body from bodies loop
    if public.record_razorpay_event(b, encode(app.hmac_sha256(convert_to('whsec_test_26', 'UTF8'), convert_to(b, 'UTF8')), 'hex')) <> 'accepted' then
      raise exception 'gifts test failed: webhook refused';
    end if;
  end loop;
  if (select project_id from public.donations where razorpay_payment_id = 'pay_26a') is distinct from '00000000-0000-4000-8000-0000000026b1'::uuid then
    raise exception 'gifts test failed: the donation does not carry the project';
  end if;
  if (select project_id from public.donations where razorpay_payment_id = 'pay_26b') is not null then
    raise exception 'gifts test failed: a general gift was given a project';
  end if;
  if app.project_raised_paise('00000000-0000-4000-8000-0000000026b1') <> 250000 then
    raise exception 'gifts test failed: the raised figure misses the gift or counts it twice';
  end if;
  if (select raised_paise from public.projects_public where slug = 'gift-live' and locale = 'en') is not null then
    raise exception 'gifts test failed: raised figure public without the switch';
  end if;
end $$;

-- Where a picture is used ------------------------------------------------------------

insert into public.media (id, storage_path, mime_type, variants, alt_text, art_direction) values
  ('00000000-0000-4000-8000-0000000026e1', 'p/26a.webp', 'image/webp', '{"480": "a"}', '{"en": "Hero"}', '{"about.image": "note"}'),
  ('00000000-0000-4000-8000-0000000026e2', 'p/26b.webp', 'image/webp', '{"480": "b"}', '{"en": "Older"}', '{"about.image": "note"}');
insert into public.media_consents (media_id, who, how, consented_on, scope, reference) values
  ('00000000-0000-4000-8000-0000000026e1', 'P', 'form', current_date, 'site', 'C-26a'),
  ('00000000-0000-4000-8000-0000000026e2', 'P', 'form', current_date, 'site', 'C-26b');
insert into public.pillars (id, slug, is_published, hero_media_id)
  values ('00000000-0000-4000-8000-0000000026f1', 'hero-pillar', true, '00000000-0000-4000-8000-0000000026e1');
insert into public.seo_fields (path, locale, og_media_id) values ('/about', 'en', '00000000-0000-4000-8000-0000000026e1');

-- Not published yet, so the pillar page must not get it.
set local role anon;
do $$ begin
  if exists (select 1 from public.media_slots_public where slot = 'pillar.image:hero-pillar') then
    raise exception 'media test failed: an unpublished hero image is public';
  end if;
end $$;
reset role;

update public.media set consent_status = 'held', public_path = 'media/26-' || storage_path, is_published = true,
       published_locales = '{en}', published_at = case storage_path when 'p/26a.webp' then now() else now() - interval '1 day' end
 where id in ('00000000-0000-4000-8000-0000000026e1', '00000000-0000-4000-8000-0000000026e2');

set local role anon;
do $$ begin
  if (select alt_text ->> 'en' from public.media_slots_public where slot = 'pillar.image:hero-pillar') is distinct from 'Hero' then
    raise exception 'media test failed: the pillar hero image is not public';
  end if;
  begin
    perform 1 from public.media_usages;
    raise exception 'media test failed: anon read media_usages';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000026a1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;
do $$
declare used text;
begin
  -- The older image has the same slot note but does not fill the slot.
  select string_agg(entity_type, ' ' order by entity_type) into used
    from public.media_usages where media_id = '00000000-0000-4000-8000-0000000026e2';
  if used <> 'gallery' then raise exception 'media test failed: older image is used in %', used; end if;

  select string_agg(entity_type || ':' || slot, ' ' order by entity_type) into used
    from public.withdraw_media_consent('00000000-0000-4000-8000-0000000026e1');
  if used is distinct from 'gallery: pillar:hero-pillar share_image:/en/about slot:about.image' then
    raise exception 'media test failed: withdrawal listed %', used;
  end if;
end $$;
reset role;

set local role anon;
do $$ begin
  if exists (select 1 from public.media_slots_public where alt_text ->> 'en' = 'Hero') then
    raise exception 'media test failed: the image is still public after the withdrawal';
  end if;
end $$;
reset role;

-- Every column that points at a picture is part of media_usages.
do $$
declare missing text;
begin
  select string_agg(c.conrelid::regclass || '.' || a.attname, ', ') into missing
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
   where c.contype = 'f' and c.confrelid = 'public.media'::regclass
     and c.conrelid <> 'public.media_consents'::regclass
     and not exists (select 1 from information_schema.view_column_usage u
                      where u.view_schema = 'public' and u.view_name = 'media_usages'
                        and u.table_schema = 'public' and u.column_name = a.attname
                        and format('%I.%I', u.table_schema, u.table_name)::regclass = c.conrelid);
  if missing is not null then raise exception 'media test failed: not in media_usages: %', missing; end if;
end $$;

select 'project gifts, closed objectives and media use: pass' as result;

rollback;
