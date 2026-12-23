# نشر تطبيق أندرويد من الموقع

- الصفحة: `https://bratshocar.com/download`
- الرابط الثابت للملف: `https://bratshocar.com/download/apk` (يحوّل إلى أحدث إصدار)
- التخزين: Cloudflare R2، bucket باسم `bratsho-downloads` على `downloads.bratshocar.com`
  - `android/v<رقم البناء>/app-release.apk` (لا يُستبدل أبداً)
  - `android/latest.json` (تقرأ منه الصفحة الإصدار والحجم والتاريخ)

## الإعداد مرة واحدة

```powershell
npx wrangler@3.114.17 login
npx wrangler@3.114.17 r2 bucket create bratsho-downloads
npx wrangler@3.114.17 r2 bucket domain add bratsho-downloads --domain downloads.bratshocar.com --zone-id <ZONE_ID>
```

`ZONE_ID` يظهر في لوحة Cloudflare داخل صفحة النطاق bratshocar.com. يجب تفعيل R2 في الحساب أولاً.

## نشر إصدار جديد

1. ابنِ من مستودع التطبيق بمفتاح الإصدار الأصلي، برقم بناء أكبر من المنشور:

   ```powershell
   flutter build apk --release --target-platform android-arm,android-arm64 --android-project-arg=armOnly=true --build-name=1.0.1 --build-number=95
   ```

2. افحص ثم ارفع (من مجلد الموقع). دون `--upload` لا يُرفع شيء:

   ```powershell
   node scripts/publish-apk.mjs C:\path\app-release.apk --note "ما الجديد"
   ```

   ```powershell
   node scripts/publish-apk.mjs C:\path\app-release.apk --note "ما الجديد" --upload
   ```

في أول نشر فقط، قبل ربط النطاق، أضف `--first`.

لا حاجة لإعادة نشر الموقع؛ تتحدّث الصفحة خلال نحو 5 دقائق.

السكربت يرفض: معرّف حزمة مختلفاً، نسخة Debug، توقيعاً بمفتاح آخر، ورقم بناء غير أكبر من المنشور.

## انتبه

- نسخ الاختبار (rc) التي تُثبَّت على الهواتف تشارك نفس تسلسل أرقام البناء.
- إن نُشر التطبيق على Google Play مع Play App Signing بمفتاح مختلف، فلن يستطيع
  مستخدمو Play تحديثه من الموقع ولا العكس دون حذف التطبيق. عند تفعيل Play ارفع
  مفتاح `bratsho-release.jks` نفسه كمفتاح توقيع التطبيق.
