-- 0015 Administrator-only rules the admin also shows (task1 Stages 5.5, 6.1).

-- Consent withdrawal is an administrator's decision (TDD §9.3 step 5). Same
-- body as 0008, with the role check first; the public wrapper from 0011 calls this.
create or replace function app.withdraw_media_consent(p_media uuid)
returns table (entity_type text, entity_id uuid, slot text)
language plpgsql set search_path = '' as $$
begin
  if not coalesce(app.is_admin(), false) then
    raise exception 'Only an administrator can withdraw consent.' using errcode = '42501';
  end if;
  update public.media_consents c
     set withdrawn_at = now(), withdrawn_by = auth.uid()
   where c.media_id = p_media and c.withdrawn_at is null;
  update public.media m
     set consent_status = 'withdrawn', is_published = false, published_locales = '{}'
   where m.id = p_media;
  if not found then
    raise exception 'media % not found or not editable', p_media;
  end if;
  return query select u.entity_type, u.entity_id, u.slot from public.media_usages u where u.media_id = p_media;
end $$;

-- Deleting an enquiry on request (DPDP Act, TDD §12) is an administrator's job,
-- as for subscribers; editors still read, assign and update enquiries.
drop policy leads_delete on public.leads;
create policy leads_delete on public.leads for delete to authenticated using (app.is_admin());
