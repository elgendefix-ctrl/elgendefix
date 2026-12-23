-- Fix tracking event trigger timestamp source; bookings has no updated_at column.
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
