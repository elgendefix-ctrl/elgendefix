-- Link customer bookings to authenticated Supabase accounts.
-- Applied to project ddaowmiymnmscuwzyykc on 2026-12-23.
-- Existing rows remain unlinked (user_id IS NULL) until verified manually.

alter table public.bookings
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists bookings_user_id_created_at_idx
  on public.bookings(user_id, created_at desc);

grant usage on schema private to authenticated;

drop policy if exists "Customers read their own bookings" on public.bookings;
create policy "Customers read their own bookings"
  on public.bookings for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Customers read own tracking events" on public.booking_tracking_events;
create policy "Customers read own tracking events"
  on public.booking_tracking_events for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins view customer profiles" on public.profiles;
create policy "Admins view customer profiles"
  on public.profiles for select to authenticated
  using ((select private.is_admin()));

create or replace function private.create_my_booking(
  p_customer_name text,
  p_phone text,
  p_device_type text,
  p_issue text,
  p_preferred_date date,
  p_service_product_id uuid default null,
  p_payment_proof_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_title text := null;
  v_price numeric(10,2) := null;
begin
  if v_user_id is null then
    raise exception 'سجّل الدخول أولاً لإرسال طلب الصيانة';
  end if;

  if length(trim(coalesce(p_customer_name,''))) not between 2 and 90
    or length(trim(coalesce(p_phone,''))) not between 7 and 25
    or p_device_type not in ('ماوس','كيبورد','سماعة','أخرى')
    or length(trim(coalesce(p_issue,''))) not between 5 and 1200 then
    raise exception 'راجع بيانات الحجز وحاول مرة أخرى';
  end if;

  if p_service_product_id is not null then
    select title, price into v_title, v_price
    from public.service_catalog
    where id = p_service_product_id and is_active = true;
    if not found then
      raise exception 'الخدمة المختارة لم تعد متاحة';
    end if;
  end if;

  if p_payment_proof_path is not null then
    if p_payment_proof_path !~ '^proofs/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
      or not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'payment-proofs' and o.name = p_payment_proof_path
      ) then
      raise exception 'صورة التحويل غير موجودة أو مسارها غير صحيح';
    end if;
  end if;

  insert into public.bookings(
    user_id, customer_name, phone, device_type, issue, preferred_date,
    status, admin_note, cancel_token_hash,
    service_product_id, service_product_title, service_price, payment_proof_path
  )
  values (
    v_user_id, trim(p_customer_name), trim(p_phone), p_device_type, trim(p_issue),
    p_preferred_date, 'pending', null, null,
    p_service_product_id, v_title, v_price, p_payment_proof_path
  )
  returning id into v_id;

  return v_id;
end;
$function$;

revoke all on function private.create_my_booking(text,text,text,text,date,uuid,text)
  from public, anon, authenticated;
grant execute on function private.create_my_booking(text,text,text,text,date,uuid,text)
  to authenticated;

create or replace function public.create_my_booking(
  p_customer_name text,
  p_phone text,
  p_device_type text,
  p_issue text,
  p_preferred_date date,
  p_service_product_id uuid default null,
  p_payment_proof_path text default null
)
returns uuid
language sql
set search_path = ''
as $function$
  select private.create_my_booking($1,$2,$3,$4,$5,$6,$7);
$function$;

revoke all on function public.create_my_booking(text,text,text,text,date,uuid,text)
  from public, anon, authenticated;
grant execute on function public.create_my_booking(text,text,text,text,date,uuid,text)
  to authenticated;

create or replace function private.submit_my_shipment_waybill(
  p_booking_id uuid,
  p_carrier text,
  p_tracking_number text,
  p_waybill_path text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_status text;
begin
  if v_user_id is null then
    raise exception 'سجّل الدخول أولاً';
  end if;

  if p_carrier is null or length(trim(p_carrier)) not between 2 and 80
    or p_tracking_number is null or length(trim(p_tracking_number)) not between 2 and 100
    or p_waybill_path is null
    or p_waybill_path !~ ('^waybills/' || p_booking_id::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$') then
    raise exception 'بيانات بوليصة الشحن غير صحيحة';
  end if;

  select b.status into v_status
  from public.bookings b
  where b.id = p_booking_id and b.user_id = v_user_id
  for update;

  if not found then
    raise exception 'الطلب غير موجود في حسابك';
  end if;

  if v_status not in ('confirmed','awaiting_customer_shipment') then
    raise exception 'رفع البوليصة غير متاح في المرحلة الحالية';
  end if;

  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'shipment-waybills' and o.name = p_waybill_path
  ) then
    raise exception 'صورة بوليصة الشحن غير موجودة';
  end if;

  update public.bookings
  set inbound_carrier = trim(p_carrier),
      inbound_tracking_number = trim(p_tracking_number),
      inbound_waybill_path = p_waybill_path,
      status = 'customer_shipped'
  where id = p_booking_id and user_id = v_user_id
    and inbound_waybill_path is null;

  if not found then
    raise exception 'تم إرسال بوليصة لهذا الطلب بالفعل';
  end if;

  return true;
end;
$function$;

revoke all on function private.submit_my_shipment_waybill(uuid,text,text,text)
  from public, anon, authenticated;
grant execute on function private.submit_my_shipment_waybill(uuid,text,text,text)
  to authenticated;

create or replace function public.submit_my_shipment_waybill(
  p_booking_id uuid,
  p_carrier text,
  p_tracking_number text,
  p_waybill_path text
)
returns boolean
language sql
set search_path = ''
as $function$
  select private.submit_my_shipment_waybill($1,$2,$3,$4);
$function$;

revoke all on function public.submit_my_shipment_waybill(uuid,text,text,text)
  from public, anon, authenticated;
grant execute on function public.submit_my_shipment_waybill(uuid,text,text,text)
  to authenticated;

create or replace function private.can_upload_shipment_waybill(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when auth.uid() is not null
      and p_name ~ '^waybills/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
    then exists (
      select 1 from public.bookings b
      where b.id = split_part(p_name,'/',2)::uuid
        and b.user_id = auth.uid()
        and b.status in ('confirmed','awaiting_customer_shipment')
        and b.inbound_waybill_path is null
    )
    else false
  end;
$function$;

drop policy if exists "Customers upload shipment waybills" on storage.objects;
create policy "Signed-in customers upload own shipment waybills"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'shipment-waybills'
    and (select private.can_upload_shipment_waybill(name))
  );

drop policy if exists "Public can upload payment proof images" on storage.objects;
create policy "Signed-in customers upload payment proof images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = 'proofs'
    and name ~ '^proofs/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
  );

revoke execute on function public.create_public_booking_short(text,text,text,text,date,text,uuid,text)
  from public, anon, authenticated;
revoke execute on function public.create_public_booking_with_product(text,text,text,text,date,text,uuid,text)
  from public, anon, authenticated;
revoke execute on function public.get_public_booking_tracking_by_code(text,text)
  from public, anon, authenticated;
revoke execute on function public.get_public_booking_tracking(uuid,text)
  from public, anon, authenticated;
revoke execute on function public.submit_public_shipment_waybill_by_code(text,text,text,text,text)
  from public, anon, authenticated;
revoke execute on function public.submit_public_shipment_waybill(uuid,text,text,text,text)
  from public, anon, authenticated;

update public.bookings set cancel_token_hash = null where cancel_token_hash is not null;
