-- 0043 Enquiry routing (Agreement 3.7): an administrator chooses who receives each of the
-- seven enquiry types. A new enquiry or callback of that type gets that person as its owner,
-- and the website may ask where to send the notice. With nobody chosen, or someone no longer
-- active, nothing changes: no owner, and the notice goes to STAFF_NOTIFY_EMAIL. Changes no row.

create table public.enquiry_routes (
  enquiry_type public.enquiry_type primary key,
  owner_id uuid references public.admin_users (id) on delete set null,  -- null = nobody chosen
  updated_by uuid references public.admin_users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger enquiry_routes_touch before update on public.enquiry_routes
  for each row execute function app.touch_updated_at();
select app.secure_table('public.enquiry_routes', 'staff', 'admin');
grant select, insert, update, delete on public.enquiry_routes to authenticated, service_role;

-- After, not before: the visitor-insert policy (0018) goes on refusing any row that arrives with an
-- owner, and it checks the row after "before" triggers have run. security definer because a visitor
-- may not update a lead. An enquiry is never lost because routing failed; it just has no owner.
create function app.route_enquiry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.leads l set assigned_owner = u.id
    from public.enquiry_routes r join public.admin_users u on u.id = r.owner_id and u.is_active
   where l.id = new.id and r.enquiry_type = new.enquiry_type;
  return null;
exception when others then
  raise warning 'enquiry % saved without an owner: %', new.id, sqlstate;
  return null;
end $$;
revoke all on function app.route_enquiry() from public, anon, authenticated;

create trigger leads_route after insert on public.leads
  for each row when (new.assigned_owner is null) execute function app.route_enquiry();

-- The address for the notice, for the website only: the public key alone is refused.
create function public.enquiry_notify_email(p_type public.enquiry_type) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.from_website() then
    raise exception 'enquiry_notify_email: not from the website' using errcode = '42501';
  end if;
  return (select u.email from public.enquiry_routes r
            join public.admin_users u on u.id = r.owner_id and u.is_active
           where r.enquiry_type = p_type);
end $$;
revoke all on function public.enquiry_notify_email(public.enquiry_type) from public;
grant execute on function public.enquiry_notify_email(public.enquiry_type) to anon, authenticated, service_role;
