# بناء تطبيق فلوسي لأندرويد

تم تجهيز نسخة Android باستخدام Capacitor، ومعرّف التطبيق هو `com.tariq.flousy`.

## البناء المحلي

```bash
pnpm install
pnpm build:static
pnpm exec cap sync android
cd android
./gradlew assembleDebug
```

ينتج الملف في:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## البناء عبر GitHub

يوجد Workflow في `.github/workflows/android-apk.yml` يعمل تلقائيًا عند الدفع إلى `main`، ويمكن تشغيله يدويًا من تبويب Actions. بعد اكتماله، يتم تنزيل ملف `flousy-debug-apk` من Artifacts.

هذه نسخة Debug للتجربة. قبل النشر في Google Play نحتاج إنشاء توقيع Release وملف AAB، ثم إضافة اسم الحزمة وسياسة الخصوصية وبيانات المتجر.
