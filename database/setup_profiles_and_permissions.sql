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

commit;
