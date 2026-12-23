-- Secure public booking workflow and admin-only management.
alter table public.bookings add column if not exists cancel_token_hash text;
create index if not exists bookings_created_at_idx on public.bookings(created_at desc);
create index if not exists service_records_published_created_idx on public.service_records(is_published,created_at desc);
create index if not exists reviews_published_created_idx on public.reviews(is_published,created_at desc);
drop policy if exists "admins read own admin profile" on public.admin_users;
create policy "admins read own admin profile" on public.admin_users for select to authenticated using(user_id=(select auth.uid()));
revoke all on function public.is_site_admin() from public;
revoke all on function public.is_site_admin() from anon;
grant execute on function public.is_site_admin() to authenticated;
create or replace function public.create_public_booking(p_customer_name text,p_phone text,p_device_type text,p_issue text,p_preferred_date date,p_cancel_token text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if p_cancel_token is null or length(p_cancel_token)<32 or length(p_cancel_token)>128 then raise exception 'Invalid cancellation token'; end if;
 if length(trim(coalesce(p_customer_name,''))) not between 2 and 90 or length(trim(coalesce(p_phone,''))) not between 7 and 25 or p_device_type not in ('ماوس','كيبورد','سماعة','أخرى') or length(trim(coalesce(p_issue,''))) not between 5 and 1200 then raise exception 'Please check booking details'; end if;
 insert into public.bookings(customer_name,phone,device_type,issue,preferred_date,status,admin_note,cancel_token_hash) values(trim(p_customer_name),trim(p_phone),p_device_type,trim(p_issue),p_preferred_date,'pending',null,encode(extensions.digest(p_cancel_token,'sha256'),'hex')) returning id into v_id;return v_id;
end; $$;
create or replace function public.cancel_public_booking(p_booking_id uuid,p_cancel_token text) returns boolean language plpgsql security definer set search_path='' as $$
declare v_count integer;
begin
 if p_cancel_token is null or length(p_cancel_token)<32 or length(p_cancel_token)>128 then return false; end if;
 update public.bookings set status='cancelled' where id=p_booking_id and cancel_token_hash=encode(extensions.digest(p_cancel_token,'sha256'),'hex') and status in ('pending','confirmed');
 get diagnostics v_count=row_count;return v_count=1;
end; $$;
revoke all on function public.create_public_booking(text,text,text,text,date,text) from public;
revoke all on function public.create_public_booking(text,text,text,text,date,text) from authenticated;
grant execute on function public.create_public_booking(text,text,text,text,date,text) to anon,authenticated;
revoke all on function public.cancel_public_booking(uuid,text) from public;
revoke all on function public.cancel_public_booking(uuid,text) from authenticated;
grant execute on function public.cancel_public_booking(uuid,text) to anon;\nrevoke insert,update,delete,select on public.bookings from anon;\nrevoke insert on public.bookings from authenticated;
revoke insert,update,delete,select on public.bookings from anon;
revoke insert on public.bookings from authenticated;
