# آرامش و هنر (Cloudflare Workers + D1)

## راه‌اندازی
1. همه‌ی فایل‌های این پروژه را در ریشه‌ی یک مخزن **خصوصی** گیت‌هاب آپلود کنید (Add file → Upload files).
2. در داشبورد کلودفلر: **Workers & Pages → Create → Import a repository** و مخزن را انتخاب کنید.
   - Project name: `aramesh-honar` (باید با `name` در `wrangler.jsonc` یکی باشد)
   - Build command: خالی
   - Deploy command: `npx wrangler deploy`
3. بعد از دیپلوی: **Worker → Settings → Variables and Secrets → Add**
   - `ADMIN_PASSWORD` از نوع **Secret**، حداقل ۱۲ کاراکتر (الزامی)
   - `ADMIN_USERNAME` (اختیاری، پیش‌فرض `admin`)
4. آدرس سایت را باز کنید. جدول‌ها خودکار ساخته می‌شوند. ورود مدیر: `/admin/login`

## اگر دیتابیس خودکار ساخته نشد
در **Storage & Databases → D1** دیتابیسی با نام `aramesh-honar-db` بسازید، Database ID را کپی کنید و در
`wrangler.jsonc` کنار `database_name` این را اضافه کنید: `"database_id": "..."`

## انتقال اطلاعات از Neon
1. سایت جدید را یک بار باز کنید تا جدول‌ها ساخته شوند (هنوز درخواست آزمایشی ثبت نکنید).
2. `migrate-from-neon.sql` را در SQL Editor نئون اجرا کنید.
3. خروجی را در **D1 → aramesh-honar-db → Console** اجرا کنید.
4. اگر ساعت درخواست‌های قدیمی ۳:۳۰ عقب بود (سرور قبلی روی UTC بوده)، **فقط یک بار** و قبل از ثبت درخواست جدید اجرا کنید:
   `UPDATE appointments SET created_at = datetime(created_at, '+210 minutes');`

رمز مدیر قبلی منتقل نمی‌شود؛ رمز جدید همان `ADMIN_PASSWORD` است.

## فراموشی رمز
- با ایمیل (سرویس Resend، چون SMTP قبلی اینجا استفاده نشده): `RESEND_API_KEY` و `RESET_EMAIL` و در صورت داشتن دامنه `RESEND_FROM`
- با پیامک کاوه‌نگار: `KAVENEGAR_API_KEY` و `RESET_PHONE` و `KAVENEGAR_SENDER` (اختیاری)
- بدون این‌ها: در Console دیتابیس D1 اجرا کنید تا رمز `ADMIN_PASSWORD` دوباره معتبر شود:
  `DELETE FROM settings WHERE key = 'admin_password_hash';`

## نکته
آدرس‌های `workers.dev` ممکن است در ایران بدون فیلترشکن باز نشوند؛ بهتر است دامنه‌ی خودتان را از
**Settings → Domains & Routes** وصل کنید.
