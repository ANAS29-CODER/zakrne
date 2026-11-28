# النشر والتحديث

## مرة واحدة: التجهيز
1. أنشئ مستودعاً **عاماً** على GitHub باسم `zakrne` تحت `ANAS29-CODER` وارفع الكود:
   ```
   git remote add origin https://github.com/ANAS29-CODER/zakrne.git
   git push -u origin master
   ```
2. **VS Code Marketplace**:
   - سجّل في dev.azure.com، ثم User settings ← Personal access tokens:
     Organization = All accessible organizations، Scopes = Marketplace ← Manage.
   - من marketplace.visualstudio.com/manage أنشئ Publisher.
     **يجب أن يطابق معرّفه حقل `publisher` في package.json** (حالياً `anas29-coder`).
   - `npx vsce login anas29-coder`
3. **Open VSX** (لـ Cursor وVSCodium):
   - سجّل في open-vsx.org بحساب GitHub، ووقّع Publisher Agreement، وأنشئ Access Token.
   - `npx ovsx create-namespace anas29-coder -p <token>`

## كل إصدار
```
npm run typecheck && npm test
# حدّث CHANGELOG.md
npx vsce publish patch     # إصلاح: 0.1.0 → 0.1.1   (minor لميزة، major لتغيير كبير)
npx ovsx publish -p <token>
git push --follow-tags
```
VS Code يحدّث الإضافة عند المستخدمين تلقائياً خلال ساعات، وتبقى إعداداتهم كما هي.

## قواعد حتى لا تكسر شيئاً عند المستخدمين
- **لا تغيّر** `name` (`zakrne`) ولا `publisher` بعد النشر: هما معرّف الإضافة الدائم.
- **لا تغيّر أسماء الإعدادات** (`azkar.*`) ولا معرّفات الأوامر؛ أضف جديداً بدلاً من إعادة التسمية.
- `displayName` والوصف والأيقونة يمكن تغييرها في أي إصدار.
- احذف `"preview": true` من package.json عند الإصدار المستقر (1.0.0).
