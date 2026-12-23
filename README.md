# ELGENDE FIX — Static booking website

Arabic RTL repair booking site for GitHub Pages, backed by Supabase.

## Deploy
1. Push the repository to GitHub.
2. In GitHub: Settings → Pages → Deploy from a branch → `main` / `/(root)`.
3. Public site: `https://elgendefix-ctrl.github.io/elgendefix/`
4. Admin: append `admin.html`.

## Supabase already configured
Project URL and publishable browser key are in `config.js`. The publishable key is intended for browser use; never add a service-role or secret key to this repository.

Database tables created: `bookings`, `service_records`, `reviews`, `admin_users`. Row Level Security is enabled. Public visitors can submit bookings and unpublished reviews, and read published portfolio entries/reviews. Only designated admin users can read/manage bookings, manage portfolio content and moderate reviews.

## Make your login an admin
1. In Supabase Dashboard → Authentication → Users, create an admin user with your email and a strong password (or invite your existing user).
2. Copy the user's UUID.
3. In SQL Editor run this, replacing the UUID:
```sql
insert into public.admin_users(user_id)
values ('PASTE-AUTH-USER-UUID-HERE')
on conflict (user_id) do nothing;
```
4. Open `/admin.html` and sign in with that email/password.

Do not grant admin access to public signups. Admin status is stored in `admin_users`, not user-editable profile metadata.

## Important operational notes
- Booking rows are private: no public list, lookup or unauthenticated cancellation is exposed. Contact the shop to cancel or change a booking; an admin can update status in the dashboard.
- Reviews are held unpublished until an admin approves them.
- Portfolio images are public by design; uploads/deletes require admin login. Maximum image size is 5 MB.
- Add your real WhatsApp number and business contact details in the footer before advertising the site.
- Add CAPTCHA / rate limiting and a verified cancellation workflow (OTP or secure per-booking token) before relying on the public form at scale.
