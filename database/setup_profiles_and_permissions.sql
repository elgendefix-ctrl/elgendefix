-- ELGENDE FIX: profiles, auth trigger, and least-privilege table grants
-- Applied to Supabase project ddaowmiymnmscuwzyykc on 2026-12-23.

begin;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), '')),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''), nullif(trim(new.raw_user_meta_data ->> 'picture'), ''))
  )
  on conflict (id) do nothing;
  return new;
end;
$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.handle_new_user() to supabase_auth_admin;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();
drop function if exists public.handle_new_user();

create or replace function public.set_profile_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
grant execute on function public.set_profile_updated_at() to public;
drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles
for each row execute function public.set_profile_updated_at();

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile" on public.profiles
for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles
for update to authenticated using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name, avatar_url) on table public.profiles to authenticated;

insert into public.profiles (id, email, full_name, avatar_url)
select u.id, u.email,
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'name'), '')),
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'avatar_url'), ''), nullif(trim(u.raw_user_meta_data ->> 'picture'), ''))
from auth.users u
on conflict (id) do update
set email = excluded.email,
    full_name = coalesce(public.profiles.full_name, excluded.full_name),
    avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url);

revoke all on table public.admin_users from anon, authenticated;
grant select on table public.admin_users to authenticated;

revoke all on table public.bookings from anon, authenticated;
grant select, update on table public.bookings to authenticated;

revoke all on table public.service_records from anon, authenticated;
grant select on table public.service_records to anon, authenticated;
grant insert, update, delete on table public.service_records to authenticated;

revoke all on table public.reviews from anon, authenticated;
grant select, insert on table public.reviews to anon;
grant select, insert, update, delete on table public.reviews to authenticated;

revoke all on table public.inquiries from anon, authenticated;
grant select, update on table public.inquiries to authenticated;


-- Keep public read permissions separate from authenticated admin permissions.
drop policy if exists "admins manage work" on public.service_records;
drop policy if exists "public read published work" on public.service_records;
create policy "Anon can read published work"
on public.service_records for select to anon using (is_published = true);
create policy "Authenticated can read published work or all as admin"
on public.service_records for select to authenticated
using (is_published = true or (select private.is_site_admin()));
create policy "Admins insert work"
on public.service_records for insert to authenticated
with check ((select private.is_site_admin()));
create policy "Admins update work"
on public.service_records for update to authenticated
using ((select private.is_site_admin()))
with check ((select private.is_site_admin()));
create policy "Admins delete work"
on public.service_records for delete to authenticated
using ((select private.is_site_admin()));

drop policy if exists "admins manage reviews" on public.reviews;
drop policy if exists "public read published reviews" on public.reviews;
create policy "Anon can read published reviews"
on public.reviews for select to anon using (is_published = true);
create policy "Authenticated can read published reviews or all as admin"
on public.reviews for select to authenticated
using (is_published = true or (select private.is_site_admin()));
create policy "Admins update reviews"
on public.reviews for update to authenticated
using ((select private.is_site_admin()))
with check ((select private.is_site_admin()));
create policy "Admins delete reviews"
on public.reviews for delete to authenticated
using ((select private.is_site_admin()));


-- Keep RPC entry points public and SECURITY INVOKER; run privileged SQL only in private helpers.
create or replace function private.create_public_booking(
  p_customer_name text, p_phone text, p_device_type text,
  p_issue text, p_preferred_date date, p_cancel_token text
)
returns uuid language plpgsql security definer set search_path = ''
as $
declare v_id uuid;
begin
  if p_cancel_token is null or length(p_cancel_token) < 32 or length(p_cancel_token) > 128 then
    raise exception 'Invalid cancellation token';
  end if;
  if length(trim(coalesce(p_customer_name,''))) not between 2 and 90
    or length(trim(coalesce(p_phone,''))) not between 7 and 25
    or p_device_type not in ('ماوس','كيبورد','سماعة','أخرى')
    or length(trim(coalesce(p_issue,''))) not between 5 and 1200 then
    raise exception 'Please check the booking details';
  end if;
  insert into public.bookings(customer_name,phone,device_type,issue,preferred_date,status,admin_note,cancel_token_hash)
  values (trim(p_customer_name),trim(p_phone),p_device_type,trim(p_issue),p_preferred_date,'pending',null,
    encode(extensions.digest(p_cancel_token,'sha256'),'hex'))
  returning id into v_id;
  return v_id;
end;
$;

create or replace function private.get_public_booking_status(p_booking_id uuid, p_cancel_token text)
returns table(booking_id uuid, device_type text, status text, preferred_date date, created_at timestamptz)
language sql stable security definer set search_path = ''
as $
  select b.id, b.device_type, b.status, b.preferred_date, b.created_at
  from public.bookings b
  where b.id = p_booking_id
    and p_cancel_token is not null
    and length(p_cancel_token) between 32 and 128
    and b.cancel_token_hash = encode(extensions.digest(p_cancel_token,'sha256'),'hex')
  limit 1;
$;

create or replace function private.cancel_public_booking(p_booking_id uuid, p_cancel_token text)
returns boolean language plpgsql security definer set search_path = ''
as $
declare v_count integer;
begin
  if p_cancel_token is null or length(p_cancel_token) < 32 or length(p_cancel_token) > 128 then
    return false;
  end if;
  update public.bookings set status = 'cancelled'
  where id = p_booking_id
    and cancel_token_hash = encode(extensions.digest(p_cancel_token,'sha256'),'hex')
    and status in ('pending','confirmed');
  get diagnostics v_count = row_count;
  return v_count = 1;
end;
$;

create or replace function private.submit_public_inquiry(p_customer_name text, p_phone text, p_subject text, p_message text)
returns uuid language plpgsql security definer set search_path = ''
as $
declare v_id uuid;
begin
  if char_length(trim(coalesce(p_customer_name,''))) not between 2 and 90
    or char_length(trim(coalesce(p_phone,''))) not between 7 and 25
    or char_length(trim(coalesce(p_subject,''))) not between 3 and 120
    or char_length(trim(coalesce(p_message,''))) not between 5 and 1500 then
    raise exception 'Please check the inquiry details';
  end if;
  insert into public.inquiries(customer_name,phone,subject,message)
  values(trim(p_customer_name),trim(p_phone),trim(p_subject),trim(p_message))
  returning id into v_id;
  return v_id;
end;
$;

revoke all on function private.create_public_booking(text,text,text,text,date,text) from public;
revoke all on function private.get_public_booking_status(uuid,text) from public;
revoke all on function private.cancel_public_booking(uuid,text) from public;
revoke all on function private.submit_public_inquiry(text,text,text,text) from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.create_public_booking(text,text,text,text,date,text) to anon, authenticated;
grant execute on function private.get_public_booking_status(uuid,text) to anon, authenticated;
grant execute on function private.cancel_public_booking(uuid,text) to anon, authenticated;
grant execute on function private.submit_public_inquiry(text,text,text,text) to anon, authenticated;

create or replace function public.create_public_booking(
  p_customer_name text, p_phone text, p_device_type text,
  p_issue text, p_preferred_date date, p_cancel_token text
)
returns uuid language sql security invoker set search_path = ''
as $ select private.create_public_booking($1,$2,$3,$4,$5,$6); $;

create or replace function public.get_public_booking_status(p_booking_id uuid, p_cancel_token text)
returns table(booking_id uuid, device_type text, status text, preferred_date date, created_at timestamptz)
language sql stable security invoker set search_path = ''
as $ select * from private.get_public_booking_status($1,$2); $;

create or replace function public.cancel_public_booking(p_booking_id uuid, p_cancel_token text)
returns boolean language sql security invoker set search_path = ''
as $ select private.cancel_public_booking($1,$2); $;

create or replace function public.submit_public_inquiry(
  p_customer_name text, p_phone text, p_subject text, p_message text
)
returns uuid language sql security invoker set search_path = ''
as $ select private.submit_public_inquiry($1,$2,$3,$4); $;

revoke all on function public.create_public_booking(text,text,text,text,date,text) from public;
revoke all on function public.get_public_booking_status(uuid,text) from public;
revoke all on function public.cancel_public_booking(uuid,text) from public;
revoke all on function public.submit_public_inquiry(text,text,text,text) from public;
grant execute on function public.create_public_booking(text,text,text,text,date,text) to anon, authenticated;
grant execute on function public.get_public_booking_status(uuid,text) to anon, authenticated;
grant execute on function public.cancel_public_booking(uuid,text) to anon, authenticated;
grant execute on function public.submit_public_inquiry(text,text,text,text) to anon, authenticated;

commit;
