-- ELGENDE FIX: short customer-facing tracking references and access codes
begin;

alter table public.bookings add column if not exists tracking_code text;
update public.bookings
set tracking_code='EF-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))
where tracking_code is null;
alter table public.bookings
  alter column tracking_code set default ('EF-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  alter column tracking_code set not null;
create unique index if not exists bookings_tracking_code_uidx on public.bookings(tracking_code);

create or replace function private.create_public_booking_short(
 p_customer_name text,p_phone text,p_device_type text,p_issue text,p_preferred_date date,
 p_access_code text,p_service_product_id uuid default null,p_payment_proof_path text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_tracking_code text; v_title text:=null; v_price numeric(10,2):=null;
begin
 if p_access_code is null or p_access_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$' then
   raise exception 'Invalid tracking access code'; end if;
 if length(trim(coalesce(p_customer_name,''))) not between 2 and 90
   or length(trim(coalesce(p_phone,''))) not between 7 and 25
   or p_device_type not in ('ماوس','كيبورد','سماعة','أخرى')
   or length(trim(coalesce(p_issue,''))) not between 5 and 1200 then
   raise exception 'Please check the booking details'; end if;
 if p_service_product_id is not null then
   select title,price into v_title,v_price from public.service_catalog
   where id=p_service_product_id and is_active=true;
   if not found then raise exception 'Selected service is unavailable'; end if;
 end if;
 if p_payment_proof_path is not null then
   if p_payment_proof_path !~ '^proofs/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
     or not exists(select 1 from storage.objects o where o.bucket_id='payment-proofs' and o.name=p_payment_proof_path)
   then raise exception 'Payment proof file was not found'; end if;
 end if;
 insert into public.bookings(
   customer_name,phone,device_type,issue,preferred_date,status,admin_note,cancel_token_hash,
   service_product_id,service_product_title,service_price,payment_proof_path
 ) values(
   trim(p_customer_name),trim(p_phone),p_device_type,trim(p_issue),p_preferred_date,'pending',null,
   encode(extensions.digest(p_access_code,'sha256'),'hex'),
   p_service_product_id,v_title,v_price,p_payment_proof_path
 ) returning id,tracking_code into v_id,v_tracking_code;
 return jsonb_build_object('booking_id',v_id,'tracking_code',v_tracking_code);
end;
$$;
revoke all on function private.create_public_booking_short(text,text,text,text,date,text,uuid,text) from public;
grant usage on schema private to anon,authenticated;
grant execute on function private.create_public_booking_short(text,text,text,text,date,text,uuid,text) to anon,authenticated;

create or replace function public.create_public_booking_short(
 p_customer_name text,p_phone text,p_device_type text,p_issue text,p_preferred_date date,
 p_access_code text,p_service_product_id uuid default null,p_payment_proof_path text default null
)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.create_public_booking_short($1,$2,$3,$4,$5,$6,$7,$8); $$;
revoke all on function public.create_public_booking_short(text,text,text,text,date,text,uuid,text) from public;
grant execute on function public.create_public_booking_short(text,text,text,text,date,text,uuid,text) to anon,authenticated;

create or replace function private.get_public_booking_tracking_by_code(p_tracking_code text,p_access_code text)
returns jsonb language sql stable security definer set search_path = ''
as $$
 select jsonb_build_object(
   'booking',jsonb_build_object(
     'booking_id',b.id,'tracking_code',b.tracking_code,'device_type',b.device_type,
     'status',b.status,'preferred_date',b.preferred_date,'created_at',b.created_at,
     'service_title',b.service_product_title,'service_price',b.service_price,
     'inbound_carrier',b.inbound_carrier,'inbound_tracking_number',b.inbound_tracking_number,
     'waybill_received',(b.inbound_waybill_path is not null),
     'return_carrier',b.return_carrier,'return_tracking_number',b.return_tracking_number,
     'return_waybill_available',(b.return_waybill_path is not null)
   ),
   'events',coalesce((
     select jsonb_agg(jsonb_build_object('id',e.id,'status',e.status,'title',e.title,
       'description',e.description,'actor',e.actor,'created_at',e.created_at)
       order by e.created_at,e.id)
     from public.booking_tracking_events e where e.booking_id=b.id
   ),'[]'::jsonb)
 )
 from public.bookings b
 where p_tracking_code is not null
   and b.tracking_code=upper(trim(p_tracking_code))
   and p_access_code is not null
   and p_access_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$'
   and b.cancel_token_hash=encode(extensions.digest(p_access_code,'sha256'),'hex')
 limit 1;
$$;
revoke all on function private.get_public_booking_tracking_by_code(text,text) from public;
grant execute on function private.get_public_booking_tracking_by_code(text,text) to anon,authenticated;
create or replace function public.get_public_booking_tracking_by_code(p_tracking_code text,p_access_code text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.get_public_booking_tracking_by_code($1,$2); $$;
revoke all on function public.get_public_booking_tracking_by_code(text,text) from public;
grant execute on function public.get_public_booking_tracking_by_code(text,text) to anon,authenticated;

create or replace function private.submit_public_shipment_waybill_by_code(
 p_tracking_code text,p_access_code text,p_carrier text,p_tracking_number text,p_waybill_path text
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_status text;
begin
 if p_tracking_code is null or p_tracking_code !~ '^EF-[A-F0-9]{12}$'
   or p_access_code is null or p_access_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$'
   or p_carrier is null or length(trim(p_carrier)) not between 2 and 80
   or p_tracking_number is null or length(trim(p_tracking_number)) not between 2 and 100
   or p_waybill_path is null
   or p_waybill_path !~ '^waybills/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
 then raise exception 'بيانات بوليصة الشحن غير صحيحة'; end if;
 select b.id,b.status into v_id,v_status from public.bookings b
 where b.tracking_code=upper(trim(p_tracking_code))
   and b.cancel_token_hash=encode(extensions.digest(p_access_code,'sha256'),'hex')
 for update;
 if not found then raise exception 'بيانات المتابعة غير صحيحة'; end if;
 if split_part(p_waybill_path,'/',2)<>v_id::text then raise exception 'مسار صورة البوليصة غير صحيح'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='shipment-waybills' and o.name=p_waybill_path)
 then raise exception 'صورة بوليصة الشحن غير موجودة'; end if;
 if v_status not in ('confirmed','awaiting_customer_shipment') then
   raise exception 'رفع البوليصة غير متاح في المرحلة الحالية'; end if;
 update public.bookings set inbound_carrier=trim(p_carrier),
   inbound_tracking_number=trim(p_tracking_number),inbound_waybill_path=p_waybill_path,
   status='customer_shipped' where id=v_id;
 return true;
end;
$$;
revoke all on function private.submit_public_shipment_waybill_by_code(text,text,text,text,text) from public;
grant execute on function private.submit_public_shipment_waybill_by_code(text,text,text,text,text) to anon,authenticated;
create or replace function public.submit_public_shipment_waybill_by_code(
 p_tracking_code text,p_access_code text,p_carrier text,p_tracking_number text,p_waybill_path text
)
returns boolean language sql security invoker set search_path = ''
as $$ select private.submit_public_shipment_waybill_by_code($1,$2,$3,$4,$5); $$;
revoke all on function public.submit_public_shipment_waybill_by_code(text,text,text,text,text) from public;
grant execute on function public.submit_public_shipment_waybill_by_code(text,text,text,text,text) to anon,authenticated;

commit;
