-- Users module (task1 Stage 6.4): an administrator cannot deactivate themselves
-- or change their own role, and the last active administrator cannot be
-- demoted, deactivated or deleted. Applies to every writer, staff or not.

create function app.guard_admin_users() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Serialise changes so two administrators cannot demote each other at once.
  perform pg_advisory_xact_lock(hashtext('app.guard_admin_users'));

  if tg_op = 'UPDATE' and new.id = auth.uid() and (not new.is_active or new.role <> old.role) then
    raise exception 'You cannot deactivate yourself or change your own role. Ask another administrator.';
  end if;

  if old.role = 'administrator' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'administrator' or not new.is_active)
     and not exists (
       select 1 from public.admin_users u
       where u.id <> old.id and u.role = 'administrator' and u.is_active
     ) then
    raise exception 'There must always be at least one active administrator.';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end $$;

revoke all on function app.guard_admin_users() from public, authenticated, anon;

create trigger admin_users_guard before update or delete on public.admin_users
  for each row execute function app.guard_admin_users();

-- Adding staff (decision D3): the account is invited from the Supabase dashboard;
-- an administrator then puts it on the staff list by email. security definer
-- only to look the invited account up in auth.users.
create function public.add_staff(p_email text, p_name text, p_role public.staff_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_email text := lower(trim(p_email));
begin
  if not coalesce(app.is_admin(), false) then
    raise exception 'Only an administrator can add staff.' using errcode = '42501';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Give their name.'; end if;
  select id into v_id from auth.users where lower(email) = v_email;
  if v_id is null then
    raise exception 'No invited account has that email. Invite them from the Supabase dashboard first.';
  end if;
  if exists (select 1 from public.admin_users where id = v_id) then
    raise exception 'They are already on the staff list.';
  end if;
  insert into public.admin_users (id, email, display_name, role) values (v_id, v_email, trim(p_name), p_role);
  return v_id;
end $$;

revoke all on function public.add_staff(text, text, public.staff_role) from public, anon;
grant execute on function public.add_staff(text, text, public.staff_role) to authenticated;
