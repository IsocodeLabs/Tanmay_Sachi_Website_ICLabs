-- 0030: staff edit SEO fields; a canonical override stays on this site; the
-- share image shows only while published in that language with consent on file;
-- a visitor cannot write or read the table itself. Rolls back.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000021a1', 'editor21@example.invalid'),
  ('00000000-0000-4000-8000-0000000021a2', 'stranger21@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active)
  values ('00000000-0000-4000-8000-0000000021a1', 'editor21@example.invalid', 'Editor twenty-one', 'editor', true);

insert into public.media (id, storage_path, mime_type, alt_text, variants) values
  ('00000000-0000-4000-8000-0000000021d1', 's/1.webp', 'image/webp', '{"en": "Shown"}', '{"960": "s/1/960.webp"}');
insert into public.media_consents (media_id, who, how, consented_on, scope, reference) values
  ('00000000-0000-4000-8000-0000000021d1', 'P', 'form', current_date, 'site', 'S-1');
update public.media set consent_status = 'held', public_path = 'media/s', is_published = true, published_at = now(), published_locales = '{en}'
 where id = '00000000-0000-4000-8000-0000000021d1';

-- An editor (two-step session) may write.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000021a1', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
set local role authenticated;
insert into public.seo_fields (path, locale, title, canonical_path, og_media_id) values
  ('/work', 'en', 'Custom', '/en/projects', '00000000-0000-4000-8000-0000000021d1'),
  ('/work', 'hi', null, '/hi', '00000000-0000-4000-8000-0000000021d1'),
  ('/about', 'en', null, null, null);
do $$
declare bad text;
begin
  foreach bad in array array['https://evil.example/en', '//evil.example', '/en//evil.example', '/\evil.example', '/work', '/english',
                             '/en/', '/en/../x', '/en/work?x=1', '/en/work#x', 'javascript:alert(1)', '', E'/en/work\n', '/admin'] loop
    begin
      update public.seo_fields set canonical_path = bad where path = '/about';
      raise exception 'seo test failed: canonical % was accepted', bad;
    exception when check_violation then null;
    end;
  end loop;
end $$;
reset role;

-- A signed-in person who is not staff may not.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000021a2', true);
set local role authenticated;
do $$
begin
  insert into public.seo_fields (path, locale, title) values ('/give', 'en', 'Hijacked');
  raise exception 'seo test failed: a stranger wrote SEO fields';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role anon;
do $$
begin
  if (select og_image_variants ->> '960' from public.seo_fields_public where path = '/work' and locale = 'en') is distinct from 's/1/960.webp'
     or (select canonical_path from public.seo_fields_public where path = '/work' and locale = 'en') is distinct from '/en/projects' then
    raise exception 'seo test failed: the public view misses the share image or the canonical';
  end if;
  if (select coalesce(og_image_path, og_image_variants::text, og_image_alt::text) from public.seo_fields_public where path = '/work' and locale = 'hi') is not null then
    raise exception 'seo test failed: an image published only in English shows on the Hindi page';
  end if;
  begin
    perform 1 from public.seo_fields;
    raise exception 'seo test failed: anon read the table';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Consent withdrawn behind the image's back: the page row stays, its image goes.
update public.media_consents set withdrawn_at = now() where media_id = '00000000-0000-4000-8000-0000000021d1';
set local role anon;
do $$
begin
  if (select og_image_variants from public.seo_fields_public where path = '/work' and locale = 'en') is not null
     or (select title from public.seo_fields_public where path = '/work' and locale = 'en') is distinct from 'Custom' then
    raise exception 'seo test failed: a withdrawn image is still shared';
  end if;
end $$;
reset role;

select 'seo fields: pass' as result;

rollback;
