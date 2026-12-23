# ELGENDE FIX

موقع صيانة إكسسوارات الكمبيوتر، عربي RTL، بتصميم أسود وأصفر وأبيض، ويستخدم Supabase للحجوزات والاستفسارات ولوحة المسؤول.

## الصفحات
- الرئيسية: `https://elgendefix-ctrl.github.io/elgendefix/`
- حجز موعد: `booking.html`
- استفسار: `inquiry.html`
- متابعة طلب: `tracking.html` (تحتاج رقم الحجز ورمز المتابعة السري)
- لوحة المسؤول: `admin.html`

## لوحة المسؤول
تسجيل الدخول عبر Google فقط. لا يصبح حساب Google مسؤولًا بمجرد تسجيل الدخول؛ يجب إضافة UUID الخاص به إلى `public.admin_users`. بعد أن يسجل المسؤول الدخول إلى الموقع مرة واحدة، ابحث عن حسابه في Supabase Authentication → Users، وانسخ UUID، ثم نفّذ في SQL Editor:

```sql
insert into public.admin_users(user_id)
values ('PASTE-AUTH-USER-UUID-HERE')
on conflict (user_id) do nothing;
```

لا تمنح هذه الصلاحية لأي حساب غير موثوق. صلاحية المسؤول محفوظة في جدول منفصل ولا تعتمد على بيانات الملف الشخصي القابلة للتعديل.

## Supabase
- Project ref: `ddaowmiymnmscuwzyykc`
- المفتاح الموجود في `config.js` هو publishable key فقط. لا تضع service_role أو secret key في ملفات الموقع.
- الجداول: `bookings`, `inquiries`, `service_records`, `reviews`, `admin_users`.
- الطلبات والاستفسارات لا يمكن قراءتها من الزوار؛ الوصول إليها للمسؤولين فقط.
- متابعة الحجز تتطلب رقم الحجز ورمزًا سريًا عشوائيًا يتم إظهاره مرة واحدة عند إنشاء الحجز.
- استفسارات الزوار تُسجّل عبر RPC، ولا يمكن للزوار قراءة الاستفسارات أو تغيير حالتها.

## النشر
GitHub Pages → Settings → Pages → Deploy from branch → `main` / `/(root)`.
