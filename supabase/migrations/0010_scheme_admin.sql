-- 0010 Scheme administration (task 1 Part B, TDD §8.8, §9.1): the
-- eligibility-language guard (commitment 6), saving with a revision in the same
-- transaction, and the review queue's approve / dismiss. All run with the
-- caller's rights, so row-level security still decides who may do what.

-- Commitment 6: no scheme text tells a visitor they are eligible. Patterns from
-- the vault's Scheme Engine note ("you are eligible", "you qualify", Hindi equivalents).
create function app.has_eligibility_language(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(t, '') ~* '(\myou\s+(are|may\s+be|might\s+be|will\s+be)\s+eligible|\myou\s+qualify|\myou\s+are\s+entitled|आप\s+(पात्र|योग्य|हकदार))'
$$;

create function app.forbid_eligibility_language() returns trigger
language plpgsql set search_path = '' as $$
begin
  if app.has_eligibility_language(new.title || ' ' || coalesce(new.summary, ''))
     or (tg_table_name = 'scheme_translations' and app.has_eligibility_language(to_jsonb(new) ->> 'body')) then
    raise exception 'Scheme text must not tell a visitor they are eligible or qualify. Describe who the scheme is for instead.';
  end if;
  return new;
end $$;

create trigger schemes_no_eligibility before insert or update on public.schemes
  for each row execute function app.forbid_eligibility_language();
create trigger scheme_translations_no_eligibility before insert or update on public.scheme_translations
  for each row execute function app.forbid_eligibility_language();

-- The fields a revision tracks. verified_at / is_published are stamps, not content.
create function app.scheme_material_fields() returns text[]
language sql immutable set search_path = '' as $$
  select array['slug', 'title', 'summary', 'status', 'state', 'category', 'fields',
               'source_name', 'source_url', 'licence', 'fetched_at', 'women_relevance']
$$;

create function app.write_scheme_revision(p_scheme uuid, p_prev jsonb, p_source text, p_decision text, p_extra jsonb default '{}')
returns void language plpgsql set search_path = '' as $$
declare
  nxt jsonb := (select to_jsonb(s) from public.schemes s where s.id = p_scheme);
  changed text[] := (select array_agg(k) from unnest(app.scheme_material_fields()) k
                      where p_prev -> k is distinct from nxt -> k);
begin
  if changed is null and p_extra = '{}' then return; end if;
  insert into public.scheme_revisions (scheme_id, changed_fields, prev, next, source_of_change, reviewer, decision)
  values (p_scheme, coalesce(changed, '{}'),
          (select jsonb_object_agg(k, p_prev -> k) from unnest(changed) k),
          coalesce((select jsonb_object_agg(k, nxt -> k) from unnest(changed) k), '{}') || p_extra,
          p_source, auth.uid(), p_decision);
end $$;

-- Create (p_id null) or edit a scheme; only material fields are taken from p_row.
create function public.save_scheme(p_id uuid, p_row jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_row jsonb := (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(p_row) as e(k, v)
                   where k = any (app.scheme_material_fields()));
  v_prev jsonb := '{}';
  v_id uuid := p_id;
begin
  if p_id is null then
    insert into public.schemes (slug, title, summary, status, state, category, fields, source_name, source_url,
                                licence, fetched_at, women_relevance, created_by, updated_by)
    select r.slug, r.title, r.summary, coalesce(r.status, 'open'), coalesce(r.state, 'central'), r.category,
           coalesce(r.fields, '{}'), r.source_name, r.source_url, r.licence, r.fetched_at, r.women_relevance,
           auth.uid(), auth.uid()
      from jsonb_populate_record(null::public.schemes, v_row) r
    returning id into v_id;
  else
    v_prev := (select to_jsonb(s) from public.schemes s where s.id = p_id);
    if v_prev is null then raise exception 'That scheme no longer exists.'; end if;
    update public.schemes s
       set (slug, title, summary, status, state, category, fields, source_name, source_url, licence, fetched_at, women_relevance)
         = (select r.slug, r.title, r.summary, r.status, r.state, r.category, r.fields, r.source_name, r.source_url,
                   r.licence, r.fetched_at, r.women_relevance
              from jsonb_populate_record(s, v_row) r),
           updated_by = auth.uid()
     where s.id = p_id;
  end if;
  perform app.write_scheme_revision(v_id, v_prev, 'editor', 'accepted');
  return v_id;
end $$;

-- Review queue approval, one transaction (vault "Review queue"): apply the
-- proposed values, take the reviewer's summary and Hindi, stamp the verified
-- date and reviewer, write the revision, publish, resolve the signal.
-- change_signals.detail carries {"proposed": {<material field>: value, ...}}.
create function public.approve_change_signal(p_signal uuid, p_summary text, p_hi_title text, p_hi_summary text)
returns uuid language plpgsql set search_path = '' as $$
declare
  sig public.change_signals;
  v_prop jsonb;
  v_prev jsonb := '{}';
  v_id uuid;
begin
  select * into sig from public.change_signals where id = p_signal for update;
  if sig.id is null or sig.status <> 'open' then raise exception 'This change has already been reviewed.'; end if;
  v_prop := coalesce(sig.detail -> 'proposed', '{}');
  if nullif(btrim(p_summary), '') is not null then v_prop := v_prop || jsonb_build_object('summary', btrim(p_summary)); end if;

  v_id := sig.scheme_id;
  if v_id is null then
    v_id := public.save_scheme(null, v_prop);  -- writes the creating revision
  else
    v_prev := (select to_jsonb(s) from public.schemes s where s.id = v_id);
    update public.schemes s
       set (title, summary, status, state, category, fields, source_name, source_url, licence, fetched_at, women_relevance)
         = (select r.title, r.summary, r.status, r.state, r.category, r.fields, r.source_name, r.source_url,
                   r.licence, r.fetched_at, r.women_relevance
              from jsonb_populate_record(s, v_prop - 'slug') r),
           updated_by = auth.uid()
     where s.id = v_id;
  end if;

  update public.schemes
     set verified_at = now(), verifying_editor = auth.uid(), is_published = true,
         published_at = coalesce(published_at, now())
   where id = v_id;

  if nullif(btrim(p_hi_title), '') is not null then
    insert into public.scheme_translations (scheme_id, locale, title, summary, status, approved_by, approved_at)
    values (v_id, 'hi', btrim(p_hi_title), nullif(btrim(p_hi_summary), ''), 'published', auth.uid(), now())
    on conflict (scheme_id, locale) do update
      set title = excluded.title, summary = excluded.summary, status = 'published', ai_drafted = false,
          approved_by = excluded.approved_by, approved_at = excluded.approved_at;
  end if;

  if sig.scheme_id is not null then
    perform app.write_scheme_revision(v_id, v_prev, 'ingestion', 'accepted', jsonb_build_object('signal', sig.id));
  end if;
  update public.change_signals
     set status = 'accepted', scheme_id = v_id, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_signal;
  return v_id;
end $$;

create function public.dismiss_change_signal(p_signal uuid, p_reason text) returns void
language plpgsql set search_path = '' as $$
declare sig public.change_signals;
begin
  if nullif(btrim(p_reason), '') is null then raise exception 'Give a reason for rejecting this change.'; end if;
  select * into sig from public.change_signals where id = p_signal for update;
  if sig.id is null or sig.status <> 'open' then raise exception 'This change has already been reviewed.'; end if;
  update public.change_signals set status = 'dismissed', reviewed_by = auth.uid(), reviewed_at = now(),
         detail = detail || jsonb_build_object('reason', btrim(p_reason))
   where id = p_signal;
  if sig.scheme_id is not null then
    insert into public.scheme_revisions (scheme_id, changed_fields, prev, next, source_of_change, reviewer, decision)
    values (sig.scheme_id, array(select jsonb_object_keys(coalesce(sig.detail -> 'proposed', '{}'))), null,
            jsonb_build_object('proposed', sig.detail -> 'proposed', 'reason', btrim(p_reason), 'signal', sig.id),
            'ingestion', auth.uid(), 'rejected');
  end if;
end $$;

-- Amount bands are material too: a staff edit records a revision in the same transaction.
create function app.scheme_tranche_revision() returns trigger
language plpgsql set search_path = '' as $$
declare r public.scheme_tranches := coalesce(new, old);
begin
  if auth.uid() is not null then
    insert into public.scheme_revisions (scheme_id, changed_fields, prev, next, source_of_change, reviewer, decision)
    values (r.scheme_id, array['tranches'],
            case when tg_op <> 'INSERT' then to_jsonb(old) end,
            case when tg_op <> 'DELETE' then to_jsonb(new) end,
            'editor', auth.uid(), 'accepted');
  end if;
  return null;
end $$;

create trigger scheme_tranches_revision after insert or update or delete on public.scheme_tranches
  for each row execute function app.scheme_tranche_revision();

revoke all on function public.save_scheme(uuid, jsonb), public.approve_change_signal(uuid, text, text, text),
  public.dismiss_change_signal(uuid, text) from public, anon;
grant execute on function public.save_scheme(uuid, jsonb), public.approve_change_signal(uuid, text, text, text),
  public.dismiss_change_signal(uuid, text) to authenticated;
