-- Users module (0013): no self-deactivation, no self role change, and the last
-- active administrator stays. Runs as an administrator with two-step sign-in,
-- in a transaction; rolls back.

begin;

-- Start from a known set of staff: whatever is already here is deactivated without the guard.
set local session_replication_role = replica;
update public.admin_users set is_active = false;
set local session_replication_role = origin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin1@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a2', 'admin2@example.invalid'),
  ('00000000-0000-4000-8000-0000000000e2', 'editor2@example.invalid');
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin1@example.invalid', 'Admin one', 'administrator', true),
  ('00000000-0000-4000-8000-0000000000a2', 'admin2@example.invalid', 'Admin two', 'administrator', true),
  ('00000000-0000-4000-8000-0000000000e2', 'editor2@example.invalid', 'Editor two', 'editor', true);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true),
       set_config('request.jwt.claims', '{"aal": "aal2"}', true);
set local role authenticated;

do $$
begin
  -- Not yourself.
  begin
    update public.admin_users set is_active = false where id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'users test failed: deactivated self';
  exception when raise_exception then
    if sqlerrm like 'users test failed%' then raise; end if;
  end;
  begin
    update public.admin_users set role = 'editor' where id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'users test failed: changed own role';
  exception when raise_exception then
    if sqlerrm like 'users test failed%' then raise; end if;
  end;

  -- Other people: allowed while another administrator remains.
  update public.admin_users set role = 'administrator' where id = '00000000-0000-4000-8000-0000000000e2';
  update public.admin_users set is_active = false where id = '00000000-0000-4000-8000-0000000000a2';
  update public.admin_users set role = 'editor' where id = '00000000-0000-4000-8000-0000000000e2';
  if (select count(*) from public.admin_users where role = 'administrator' and is_active) <> 1 then
    raise exception 'users test failed: expected one active administrator';
  end if;

  -- Adding staff: only an invited account, only once.
  begin
    perform public.add_staff('nobody@example.invalid', 'Nobody', 'editor');
    raise exception 'users test failed: added an account that was never invited';
  exception when raise_exception then
    if sqlerrm like 'users test failed%' then raise; end if;
  end;
  begin
    perform public.add_staff('Editor2@example.invalid', 'Again', 'editor');
    raise exception 'users test failed: added the same person twice';
  exception when raise_exception then
    if sqlerrm like 'users test failed%' then raise; end if;
  end;
end $$;

-- An editor cannot add staff.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000e2', true);
do $$
begin
  perform public.add_staff('admin2@example.invalid', 'X', 'administrator');
  raise exception 'users test failed: editor added staff';
exception when insufficient_privilege then null;
end $$;

-- The last administrator, changed by someone who is not themselves (for example from the dashboard).
reset role;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  begin
    update public.admin_users set is_active = false where id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'users test failed: last administrator deactivated';
  exception when raise_exception then
    if sqlerrm like 'users test failed%' then raise; end if;
  end;
  begin
    delete from public.admin_users where id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'users test failed: last administrator deleted';
  exception when raise_exception then
    if sqlerrm like 'users test failed%' then raise; end if;
  end;
end $$;

rollback;
