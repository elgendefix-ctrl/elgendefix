-- ELGENDE FIX: shipment-style tracking timeline and customer waybill upload
begin;

alter table public.bookings
  add column if not exists inbound_carrier text,
  add column if not exists inbound_tracking_number text,
  add column if not exists inbound_waybill_path text,
  add column if not exists return_carrier text,
  add column if not exists return_tracking_number text,
  add column if not exists return_waybill_path text;

alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status = any (array[
    'pending','confirmed','awaiting_customer_shipment','customer_shipped',
    'received','diagnosing','in_progress','ready','return_shipped','completed','cancelled'
  ]));

create table if not exists public.booking_tracking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  status text not null,
  title text not null,
  description text not null default '',
  actor text not null default 'ELGENDE FIX',
  created_at timestamptz not null default now()
);
create index if not exists booking_tracking_events_booking_created_idx
  on public.booking_tracking_events(booking_id,created_at,id);
alter table public.booking_tracking_events enable row level security;
grant select on public.booking_tracking_events to authenticated;
revoke all on public.booking_tracking_events from anon;
drop policy if exists "Admins read booking tracking events" on public.booking_tracking_events;
create policy "Admins read booking tracking events"
  on public.booking_tracking_events for select to authenticated
  using ((select private.is_admin()));

create or replace function private.log_booking_tracking_event()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_title text; v_description text; v_actor text;
begin
  if tg_op='UPDATE' and old.status is not distinct from new.status then return new; end if;
  v_title:=case new.status
    when 'pending' then 'تم استلام طلب الصيانة'
    when 'confirmed' then 'تمت مراجعة الطلب'
    when 'awaiting_customer_shipment' then 'في انتظار شحن الجهاز'
    when 'customer_shipped' then 'تم تسليم الجهاز لشركة الشحن'
    when 'received' then 'وصل الجهاز إلى ELGENDE FIX'
    when 'diagnosing' then 'بدأ فحص الجهاز'
    when 'in_progress' then 'جاري تنفيذ الصيانة'
    when 'ready' then 'اكتملت الصيانة'
    when 'return_shipped' then 'تم شحن الجهاز إليك'
    when 'completed' then 'تم تسليم الجهاز بنجاح'
    when 'cancelled' then 'تم إلغاء الطلب'
    else 'تم تحديث حالة الطلب' end;
  v_description:=case new.status
    when 'pending' then 'طلبك وصلنا وبنراجعه. هتظهر هنا كل خطوة جديدة أولاً بأول.'
    when 'confirmed' then 'تمت مراجعة بيانات الطلب. تابع الخطوة التالية لتجهيز الجهاز للشحن.'
    when 'awaiting_customer_shipment' then 'جهّز الجهاز وسلّمه لشركة الشحن، ثم ارفع صورة بوليصة الشحن من صفحة المتابعة.'
    when 'customer_shipped' then 'استلمنا بيانات شركة الشحن وصورة البوليصة. هنتابع وصول الجهاز إلينا.'
    when 'received' then 'تم تسجيل استلام الجهاز، وسيتم نقله إلى مرحلة الفحص.'
    when 'diagnosing' then 'الفني بيشخّص العطل ويحدد المطلوب قبل أو أثناء الإصلاح.'
    when 'in_progress' then 'بدأ فريق الصيانة العمل على جهازك.'
    when 'ready' then 'الصيانة اكتملت والجهاز جاهز لخطوة الإرجاع.'
    when 'return_shipped' then 'تم تسليم الجهاز لشركة الشحن لإعادته إليك. تفاصيل الشحنة ظاهرة بالأسفل.'
    when 'completed' then 'تم تأكيد تسليم الجهاز. شكراً لثقتك في ELGENDE FIX.'
    when 'cancelled' then 'تم إلغاء طلب الصيانة.'
    else 'تم تحديث حالة الطلب.' end;
  v_actor:=case when tg_op='INSERT' then 'النظام'
                when new.status='customer_shipped' then 'العميل'
                else 'ELGENDE FIX' end;
  insert into public.booking_tracking_events(booking_id,status,title,description,actor,created_at)
  values(new.id,new.status,v_title,v_description,v_actor,now());
  return new;
end;
$$;
revoke all on function private.log_booking_tracking_event() from public;

drop trigger if exists booking_tracking_event_after_insert on public.bookings;
create trigger booking_tracking_event_after_insert after insert on public.bookings
for each row execute function private.log_booking_tracking_event();
drop trigger if exists booking_tracking_event_after_status_update on public.bookings;
create trigger booking_tracking_event_after_status_update after update of status on public.bookings
for each row when(old.status is distinct from new.status)
execute function private.log_booking_tracking_event();

insert into public.booking_tracking_events(booking_id,status,title,description,actor,created_at)
select b.id,b.status,
  case b.status when 'pending' then 'تم استلام طلب الصيانة'
    when 'confirmed' then 'تمت مراجعة الطلب' when 'in_progress' then 'جاري تنفيذ الصيانة'
    when 'completed' then 'مكتمل' when 'cancelled' then 'تم إلغاء الطلب'
    else 'حالة الطلب الحالية' end,
  'تم إنشاء سجل التتبع عند تفعيل النظام الجديد.','النظام',b.created_at
from public.bookings b
where not exists(select 1 from public.booking_tracking_events e where e.booking_id=b.id);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('shipment-waybills','shipment-waybills',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,
allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Customers upload shipment waybills" on storage.objects;
create policy "Customers upload shipment waybills" on storage.objects for insert to anon,authenticated
with check(bucket_id='shipment-waybills' and name ~ '^waybills/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$');
drop policy if exists "Admins view shipment waybills" on storage.objects;
create policy "Admins view shipment waybills" on storage.objects for select to authenticated
using(bucket_id='shipment-waybills' and (select private.is_admin()));

create or replace function private.get_public_booking_tracking(p_booking_id uuid,p_cancel_token text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'booking',jsonb_build_object(
      'booking_id',b.id,'device_type',b.device_type,'status',b.status,
      'preferred_date',b.preferred_date,'created_at',b.created_at,
      'service_title',b.service_product_title,'service_price',b.service_price,
      'inbound_carrier',b.inbound_carrier,'inbound_tracking_number',b.inbound_tracking_number,
      'waybill_received',(b.inbound_waybill_path is not null),
      'return_carrier',b.return_carrier,'return_tracking_number',b.return_tracking_number,
      'return_waybill_available',(b.return_waybill_path is not null)
    ),
    'events',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',e.id,'status',e.status,'title',e.title,'description',e.description,
        'actor',e.actor,'created_at',e.created_at
      ) order by e.created_at,e.id)
      from public.booking_tracking_events e where e.booking_id=b.id
    ),'[]'::jsonb)
  )
  from public.bookings b
  where b.id=p_booking_id and p_cancel_token is not null
    and length(p_cancel_token) between 32 and 128
    and b.cancel_token_hash=encode(extensions.digest(p_cancel_token,'sha256'),'hex')
  limit 1;
$$;
revoke all on function private.get_public_booking_tracking(uuid,text) from public;
grant usage on schema private to anon,authenticated;
grant execute on function private.get_public_booking_tracking(uuid,text) to anon,authenticated;
create or replace function public.get_public_booking_tracking(p_booking_id uuid,p_cancel_token text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.get_public_booking_tracking($1,$2); $$;
revoke all on function public.get_public_booking_tracking(uuid,text) from public;
grant execute on function public.get_public_booking_tracking(uuid,text) to anon,authenticated;

create or replace function private.submit_public_shipment_waybill(
 p_booking_id uuid,p_cancel_token text,p_carrier text,p_tracking_number text,p_waybill_path text
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_status text;
begin
  if p_cancel_token is null or length(p_cancel_token) not between 32 and 128
    or p_carrier is null or length(trim(p_carrier)) not between 2 and 80
    or p_tracking_number is null or length(trim(p_tracking_number)) not between 2 and 100
    or p_waybill_path is null
    or p_waybill_path !~ '^waybills/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
    or split_part(p_waybill_path,'/',2)<>p_booking_id::text
  then raise exception 'بيانات بوليصة الشحن غير صحيحة'; end if;
  if not exists(select 1 from storage.objects o
    where o.bucket_id='shipment-waybills' and o.name=p_waybill_path)
  then raise exception 'صورة بوليصة الشحن غير موجودة'; end if;
  select b.status into v_status from public.bookings b
  where b.id=p_booking_id
    and b.cancel_token_hash=encode(extensions.digest(p_cancel_token,'sha256'),'hex')
  for update;
  if not found then raise exception 'بيانات المتابعة غير صحيحة'; end if;
  if v_status not in ('confirmed','awaiting_customer_shipment') then
    raise exception 'رفع البوليصة غير متاح في المرحلة الحالية'; end if;
  update public.bookings set inbound_carrier=trim(p_carrier),
    inbound_tracking_number=trim(p_tracking_number),
    inbound_waybill_path=p_waybill_path,status='customer_shipped'
  where id=p_booking_id;
  return true;
end;
$$;
revoke all on function private.submit_public_shipment_waybill(uuid,text,text,text,text) from public;
grant execute on function private.submit_public_shipment_waybill(uuid,text,text,text,text) to anon,authenticated;
create or replace function public.submit_public_shipment_waybill(
 p_booking_id uuid,p_cancel_token text,p_carrier text,p_tracking_number text,p_waybill_path text
)
returns boolean language sql security invoker set search_path = ''
as $$ select private.submit_public_shipment_waybill($1,$2,$3,$4,$5); $$;
revoke all on function public.submit_public_shipment_waybill(uuid,text,text,text,text) from public;
grant execute on function public.submit_public_shipment_waybill(uuid,text,text,text,text) to anon,authenticated;

commit;
