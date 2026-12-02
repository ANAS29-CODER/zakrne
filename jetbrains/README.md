# ذكرني - Zakrne لـ Android Studio وبيئات JetBrains

نسخة «ذكرني» لـ **Android Studio** وكل بيئات JetBrains (IntelliJ IDEA، PyCharm، WebStorm، PhpStorm، Rider…)، بنفس مزايا نسخة VS Code:

- ذكر كل 15 دقيقة (قابلة للتغيير) في إشعار يختفي وحده بعد 7 ثوانٍ، مع نغمة هادئة.
- مواقيت الصلاة تُحسب على جهازك بدون إنترنت، مع تنبيه يتكرر حتى تضغط «تم».
- نافذة صغيرة فوق أي برنامج عندما تكون خارج بيئة التطوير (ويندوز، ماك، لينكس).
- الوقت المتبقي للصلاة في شريط الحالة، أذكارك الخاصة، ساعات هدوء، وطرق حساب متعددة.

**التثبيت:** Settings ← Plugins ← Marketplace ← ابحث عن **Zakrne** ← Install.
([صفحة الإضافة](https://plugins.jetbrains.com/plugin/36629-zakrne--azkar-and-prayer-times))

الأوامر: **Tools ← ذكرني**. الإعدادات: **Settings ← Tools ← ذكرني - Zakrne**.

## البناء
يحتاج JDK 21 (الموجود داخل Android Studio يكفي).
```
cd jetbrains
./gradlew buildPlugin        # على ويندوز: gradlew.bat buildPlugin
```
الناتج: `build/distributions/zakrne-jetbrains-<version>.zip`.

## التجربة في Android Studio
Settings ← Plugins ← ⚙️ ← **Install Plugin from Disk…** ← اختر ملف الـ zip، ثم أعد التشغيل.

أو شغّل نسخة تجريبية معزولة من IntelliJ IDEA:
```
./gradlew runIde
```

## الاختبارات
```
./gradlew test
```

## النشر على JetBrains Marketplace
انظر [../docs/PUBLISHING-JETBRAINS.md](../docs/PUBLISHING-JETBRAINS.md).

## الخصوصية
بدون تتبّع. الموقع يُحدَّد فقط بأمر منك وبعد موافقتك (طلب واحد إلى freeipapi.com، مقرّب لـ ~1 كم، يُخزَّن على جهازك)، أو تدخله يدوياً.
