-- ELGENDE FIX: five-digit booking references and five-digit access PINs.
-- Legacy EF- references and 12-character PINs remain accepted.

begin;

create sequence if not exists public.booking_tracking_code_seq
  as integer start with 10000 minvalue 10000 maxvalue 99999 no cycle;
alter table public.bookings alter column tracking_code
  set default lpad(nextval('public.booking_tracking_code_seq')::text,5,'0');

create table if not exists private.tracking_code_attempts (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0
);
alter table private.tracking_code_attempts enable row level security;
revoke all on private.tracking_code_attempts from public,anon,authenticated;

create or replace function private.tracking_attempt_is_allowed()
returns boolean language sql stable security definer set search_path=''
as $$
  select not exists (
    select 1 from private.tracking_code_attempts a
    where a.ip_hash=encode(extensions.digest(
      coalesce(
        split_part((nullif(current_setting('request.headers',true),'')::json)->>'x-forwarded-for',',',1),
        'unknown'
      ),'sha256'),'hex')
      and a.window_started_at > now()-interval '10 minutes'
      and a.attempts >= 10
  );
$$;
revoke all on function private.tracking_attempt_is_allowed() from public;
grant execute on function private.tracking_attempt_is_allowed() to anon,authenticated;

create or replace function private.record_tracking_failure()
returns void language plpgsql security definer set search_path=''
as $$
declare v_ip_hash text;
begin
  v_ip_hash:=encode(extensions.digest(
    coalesce(
      split_part((nullif(current_setting('request.headers',true),'')::json)->>'x-forwarded-for',',',1),
      'unknown'
    ),'sha256'),'hex');
  insert into private.tracking_code_attempts(ip_hash,window_started_at,attempts)
  values(v_ip_hash,now(),1)
  on conflict(ip_hash) do update
  set attempts=case
        when private.tracking_code_attempts.window_started_at <= now()-interval '10 minutes' then 1
        else private.tracking_code_attempts.attempts+1 end,
      window_started_at=case
        when private.tracking_code_attempts.window_started_at <= now()-interval '10 minutes' then now()
        else private.tracking_code_attempts.window_started_at end;
end;
$$;
revoke all on function private.record_tracking_failure() from public;
grant execute on function private.record_tracking_failure() to anon,authenticated;

create or replace function private.create_public_booking_short(
 p_customer_name text,p_phone text,p_device_type text,p_issue text,p_preferred_date date,
 p_access_code text,p_service_product_id uuid default null,p_payment_proof_path text default null
)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_tracking_code text; v_title text:=null; v_price numeric(10,2):=null;
begin
 if p_access_code is null or p_access_code !~ '^[0-9]{5}$' then
   raise exception 'رمز المتابعة يجب أن يكون 5 أرقام'; end if;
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
   if p_payment_proof_path !~ '^proofs/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp)$'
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
grant execute on function private.create_public_booking_short(text,text,text,text,date,text,uuid,text) to anon,authenticated;

create or replace function private.get_public_booking_tracking_by_code(p_tracking_code text,p_access_code text)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare v_result jsonb; v_is_new boolean; v_is_legacy boolean;
begin
 if not private.tracking_attempt_is_allowed() then
   raise exception 'تم إيقاف المحاولات مؤقتاً. حاول بعد 10 دقائق.'; end if;
 v_is_new:=coalesce(p_tracking_code ~ '^[0-9]{5}$',false);
 v_is_legacy:=coalesce(p_tracking_code ~ '^EF-[A-F0-9]{12}$',false);
 if not (v_is_new and coalesce(p_access_code ~ '^[0-9]{5}$',false))
    and not (v_is_legacy and coalesce(p_access_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$',false)) then
   perform private.record_tracking_failure(); return null; end if;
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
 ) into v_result
 from public.bookings b
 where b.tracking_code=upper(trim(p_tracking_code))
   and b.cancel_token_hash=encode(extensions.digest(p_access_code,'sha256'),'hex')
 limit 1;
 if v_result is null then perform private.record_tracking_failure(); end if;
 return v_result;
end;
$$;
revoke all on function private.get_public_booking_tracking_by_code(text,text) from public;
grant execute on function private.get_public_booking_tracking_by_code(text,text) to anon,authenticated;

create or replace function private.submit_public_shipment_waybill_by_code(
 p_tracking_code text,p_access_code text,p_carrier text,p_tracking_number text,p_waybill_path text
)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_status text; v_is_new boolean; v_is_legacy boolean;
begin
 if not private.tracking_attempt_is_allowed() then
   raise exception 'تم إيقاف المحاولات مؤقتاً. حاول بعد 10 دقائق.'; end if;
 v_is_new:=coalesce(p_tracking_code ~ '^[0-9]{5}$',false);
 v_is_legacy:=coalesce(p_tracking_code ~ '^EF-[A-F0-9]{12}$',false);
 if not (v_is_new and coalesce(p_access_code ~ '^[0-9]{5}$',false))
    and not (v_is_legacy and coalesce(p_access_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$',false)) then
   perform private.record_tracking_failure(); raise exception 'بيانات المتابعة غير صحيحة'; end if;
 if p_carrier is null or length(trim(p_carrier)) not between 2 and 80
   or p_tracking_number is null or length(trim(p_tracking_number)) not between 2 and 100
   or p_waybill_path is null
   or p_waybill_path !~ '^waybills/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp)$'
 then raise exception 'بيانات بوليصة الشحن غير صحيحة'; end if;
 select b.id,b.status into v_id,v_status from public.bookings b
 where b.tracking_code=upper(trim(p_tracking_code))
   and b.cancel_token_hash=encode(extensions.digest(p_access_code,'sha256'),'hex')
 for update;
 if not found then
   perform private.record_tracking_failure(); raise exception 'بيانات المتابعة غير صحيحة'; end if;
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

commit;
