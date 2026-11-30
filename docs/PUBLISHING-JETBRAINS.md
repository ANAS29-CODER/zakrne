# نشر ذكرني على JetBrains Marketplace (Android Studio وبيئات JetBrains)

## مرة واحدة
1. سجّل دخول على https://plugins.jetbrains.com بحساب JetBrains (مجاني).
2. أول رفع يكون يدوياً: **Upload plugin** ← اختر `jetbrains/build/distributions/zakrne-jetbrains-<version>.zip`.
   - License: MIT، والرابط: https://github.com/ANAS29-CODER/zakrne/blob/main/LICENSE
   - Source code: https://github.com/ANAS29-CODER/zakrne
   - Category: Tools Integration أو Miscellaneous
3. JetBrains يراجع الإضافة يدوياً في أول مرة (عادة يوم إلى يومين عمل).

## كل إصدار
1. ارفع `version` في `jetbrains/build.gradle.kts`.
2. ابنِ وتحقّق:
   ```
   cd jetbrains
   ./gradlew test buildPlugin verifyPlugin
   ```
3. ارفع الـ zip من صفحة الإضافة (Upload Update)، أو آلياً:
   - أنشئ Token من https://plugins.jetbrains.com/author/me/tokens
   - `JETBRAINS_MARKETPLACE_TOKEN=<token> ./gradlew publishPlugin`

بيئات JetBrains تعرض التحديثات للمستخدمين تلقائياً.

## قواعد
- لا تغيّر `<id>com.anasouda.zakrne</id>` في plugin.xml بعد النشر.
- اسم الإضافة في السوق بالأحرف اللاتينية (`Zakrne - Azkar and Prayer Times`)؛ الوصف والواجهة بالعربي.
