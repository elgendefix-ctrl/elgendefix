-- ELGENDE FIX: service catalog, booking price snapshots, and private payment proofs
begin;
create table if not exists public.service_catalog (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(trim(title)) between 3 and 140),
 device_type text not null check (device_type in ('ماوس','كيبورد','سماعة','أخرى')),
 description text not null default '',
 price numeric(10,2) not null check (price >= 0),
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.service_catalog enable row level security;
grant select on public.service_catalog to anon, authenticated;
grant insert,update,delete on public.service_catalog to authenticated;
create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())); $$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon,authenticated;
drop policy if exists "Active services are visible to everyone" on public.service_catalog;
create policy "Active services are visible to everyone" on public.service_catalog for select to anon,authenticated
using (is_active or (select private.is_admin()));
drop policy if exists "Admins manage service catalog" on public.service_catalog;
drop policy if exists "Admins insert service catalog" on public.service_catalog;
drop policy if exists "Admins update service catalog" on public.service_catalog;
drop policy if exists "Admins delete service catalog" on public.service_catalog;
create policy "Admins insert service catalog" on public.service_catalog for insert to authenticated
with check ((select private.is_admin()));
create policy "Admins update service catalog" on public.service_catalog for update to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete service catalog" on public.service_catalog for delete to authenticated
using ((select private.is_admin()));
alter table public.bookings
 add column if not exists service_product_id uuid references public.service_catalog(id) on delete set null,
 add column if not exists service_product_title text,
 add column if not exists service_price numeric(10,2),
 add column if not exists payment_proof_path text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('payment-proofs','payment-proofs',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Public can upload payment proof images" on storage.objects;
create policy "Public can upload payment proof images" on storage.objects for insert to anon,authenticated
with check(bucket_id='payment-proofs' and (storage.foldername(name))[1]='proofs' and name ~ '^proofs/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$');
drop policy if exists "Admins can view payment proof images" on storage.objects;
create policy "Admins can view payment proof images" on storage.objects for select to authenticated
using(bucket_id='payment-proofs' and (select private.is_admin()));
create or replace function private.create_public_booking_with_product(
 p_customer_name text,p_phone text,p_device_type text,p_issue text,p_preferred_date date,
 p_cancel_token text,p_service_product_id uuid default null,p_payment_proof_path text default null
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_title text:=null; v_price numeric(10,2):=null;
begin
 if p_cancel_token is null or length(p_cancel_token)<32 or length(p_cancel_token)>128 then raise exception 'Invalid cancellation token'; end if;
 if length(trim(coalesce(p_customer_name,''))) not between 2 and 90
  or length(trim(coalesce(p_phone,''))) not between 7 and 25
  or p_device_type not in ('ماوس','كيبورد','سماعة','أخرى')
  or length(trim(coalesce(p_issue,''))) not between 5 and 1200 then raise exception 'Please check the booking details'; end if;
 if p_service_product_id is not null then
  select title,price into v_title,v_price from public.service_catalog where id=p_service_product_id and is_active=true;
  if not found then raise exception 'Selected service is unavailable'; end if;
 end if;
 if p_payment_proof_path is not null then
  if p_payment_proof_path !~ '^proofs/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
   or not exists(select 1 from storage.objects o where o.bucket_id='payment-proofs' and o.name=p_payment_proof_path)
  then raise exception 'Payment proof file was not found'; end if;
 end if;
 insert into public.bookings(customer_name,phone,device_type,issue,preferred_date,status,admin_note,cancel_token_hash,service_product_id,service_product_title,service_price,payment_proof_path)
 values(trim(p_customer_name),trim(p_phone),p_device_type,trim(p_issue),p_preferred_date,'pending',null,
  encode(extensions.digest(p_cancel_token,'sha256'),'hex'),p_service_product_id,v_title,v_price,p_payment_proof_path)
 returning id into v_id;
 return v_id;
end; $$;
revoke all on function private.create_public_booking_with_product(text,text,text,text,date,text,uuid,text) from public;
grant usage on schema private to anon,authenticated;
grant execute on function private.create_public_booking_with_product(text,text,text,text,date,text,uuid,text) to anon,authenticated;
create or replace function public.create_public_booking_with_product(
 p_customer_name text,p_phone text,p_device_type text,p_issue text,p_preferred_date date,
 p_cancel_token text,p_service_product_id uuid default null,p_payment_proof_path text default null
) returns uuid language sql security invoker set search_path = ''
as $$ select private.create_public_booking_with_product($1,$2,$3,$4,$5,$6,$7,$8); $$;
revoke all on function public.create_public_booking_with_product(text,text,text,text,date,text,uuid,text) from public;
grant execute on function public.create_public_booking_with_product(text,text,text,text,date,text,uuid,text) to anon,authenticated;
insert into public.service_catalog(title,device_type,description,price,is_active)
select 'تغيير سويتش كيبورد Logitech G413','كيبورد','استبدال سويتش الكيبورد واختبار الزر بعد الإصلاح.',300,true
where not exists(select 1 from public.service_catalog where lower(title)=lower('تغيير سويتش كيبورد Logitech G413'));
commit;
