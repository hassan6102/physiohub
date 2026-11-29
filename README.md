# PhysioHub — منصة SaaS لأخصائيي العلاج الطبيعي

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind + Firebase (Auth, Firestore, Storage, App Check, Admin SDK) + Vercel.
الواجهة عربية بالكامل (RTL). الألوان: #123B50 / #1D7180 / #36B6A6، الخطوط Cairo وInter.

> **حالة الاختبار:** المشروع كُتب بدون اتصال بالإنترنت ولم يُنفَّذ `npm install` ولا `npm run build` ولا الاتصال بـ Firebase حقيقي. راجع `STATUS.md` لقائمة ما اختُبر وما لم يُختبر.

## ما يحتويه
المرضى (أرشفة لا حذف) · الجلسات (حذف ناعم مع سبب) · القياسات والتقدم · مكتبة التمارين (خاصة + عامة + يوتيوب) · البرامج العلاجية (نسخة لقطة لكل تمرين، جرعات، سحب وإفلات) · مشاركة البرنامج برابط سري ورمز تحقق اختياري · بوابة المريض `/p/<token>` بدون حساب مع تسجيل الإنجاز · القوالب الديناميكية · المواعيد مع كشف التعارض · التقارير (طباعة/PDF) · لوحة تحكم · لوحة إدارة المنصة `/admin`.

## التشغيل محليًا
```bash
npm install
cp .env.example .env.local      # املأ القيم من مشروع Firebase الخاص بك
npm run dev                     # http://localhost:3000
npm run check                   # typecheck + lint + build
```
Node ≥ 20.9.

## الربط بـ Firebase
1. **Authentication:** فعّل Email/Password. (اختياري) في Templates > Password reset غيّر Action URL إلى `https://<نطاقك>/reset-password` لاستخدام صفحة الاستعادة المدمجة.
2. **Firestore:** أنشئ قاعدة بيانات (Native mode).
3. **Storage:** فعّل Storage (للمرفقات الطبية الخاصة).
4. **تطبيق ويب:** انسخ إعداداته إلى متغيرات `NEXT_PUBLIC_FIREBASE_*`.
5. **Service Account:** Project settings > Service accounts > Generate key، ثم ضع القيم في `FIREBASE_ADMIN_*` (على الخادم فقط. لا ترفعها إلى GitHub).
6. **App Check (موصى به):** سجّل reCAPTCHA v3 وضع المفتاح العام في `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`، ثم فعّل الإنفاذ بعد التجربة.
7. **نشر القواعد والفهارس:**
   ```bash
   npm i -g firebase-tools && firebase login
   firebase use <project-id>
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
   بناء الفهارس قد يستغرق دقائق؛ استعلام يفتقد فهرسًا يعرض في وحدة تحكم المتصفح رابط إنشائه.
8. **أول أدمن:** سجّل حسابًا عاديًا ثم:
   ```bash
   node --env-file=.env.local scripts/set-admin.mjs you@example.com
   ```
   اخرج وادخل مرة أخرى ليظهر `/admin`.

## النشر على Vercel
أضف نفس متغيرات `.env.example` في Project Settings > Environment Variables (مع `\n` داخل `FIREBASE_ADMIN_PRIVATE_KEY` بين علامتي اقتباس)، وأضف نطاق Vercel إلى Authorized domains في Firebase Auth. مسارات `/api/*` تعمل بـ Node runtime.

## الأمان باختصار
- عزل كل طبيب في `doctors/{uid}/...` بقواعد Firestore؛ منع حذف المرضى والجلسات والسجلات وسجل التدقيق.
- روابط المشاركة: رمز عشوائي 43 حرفًا، يُخزَّن SHA-256 فقط، رمز التحقق scrypt، قفل بعد 5 محاولات خاطئة، إلغاء وانتهاء صلاحية يُفحصان على الخادم، ولا تُعرض هوية المريض.
- صلاحية الأدمن عبر custom claim فقط، وتعطيل الحساب ينفَّذ على الخادم (يُلغي الجلسات).
- لا أسرار في الكود. `.env*` ومفاتيح الخدمة مُستبعدة في `.gitignore`.
- المنصة لا تقدّم تشخيصًا طبيًا.

## تحديث العيادات المتعددة (Multi-Tenant Clinic Update)

**الحسابان:** مدير العيادة (Manager) ودكتور (Doctor) فقط. كل عيادة لها بياناتها في `clinics/{clinicId}/...`، والدكتور يرى المرضى المسندين إليه فقط (`assignedDoctorId`).

### ما يلزم منك يدويًا (بالترتيب)
1. **راجع** `firestore.rules` و`storage.rules` و`firestore.indexes.json` (لم يتم نشرها ولا تجربتها على Emulator).
2. **نسخة احتياطية قبل أي شيء:** `gcloud firestore export gs://<bucket>/backup-<date>` + نسخ ملفات Storage.
3. شغّل الترحيل في وضع التجربة (لا يكتب شيئًا): `node --env-file=.env.local scripts/migrate-to-clinics.mjs` وراجع التقرير.
4. انشر الفهارس أولًا ثم انتظر اكتمال بنائها: `firebase deploy --only firestore:indexes`.
5. نفّذ الترحيل: `node --env-file=.env.local scripts/migrate-to-clinics.mjs --execute --i-have-a-backup` (ينسخ ولا يحذف القديم، ويحفظ المعرّفات، ويجعل كل حساب قديم مدير عيادته مع `practicing=true`).
6. بعد التأكد من سلامة البيانات: `firebase deploy --only firestore:rules,storage`.
7. متغيرات البيئة على Vercel: `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` (مطلوبة لواجهات الدعوات والنقل والإنشاء).

> ملاحظة: نشر القواعد قبل الترحيل سيجعل الحسابات القديمة لا ترى بياناتها في الواجهة الجديدة (القديم للقراءة فقط).

### سير العمل
- مدير جديد: `/register` ينشئ الحساب ثم العيادة عبر `/api/clinics`.
- دعوة دكتور: من «إدارة الدكاترة» يُنشأ رابط يُنسخ أو يُرسل واتساب (صلاحية 7 أيام، التجزئة SHA-256، البريد لازم يطابق). لا يوجد إرسال بريد تلقائي.
- نقل مريض (مدير فقط، `/api/clinic/patients/[id]/transfer`): يُحدّث `assignedDoctorId` على المريض وكل سجلاته، ولا يغيّر `createdBy`، ويسجل في Audit Log. لا يُحذف شيء.
- الأدوار في Custom Claims (`clinicId`, `role`)؛ الواجهات البرمجية تعيد قراءة `users/{uid}` من Firestore كمصدر الحقيقة، والقواعد تعتمد الـ claims (قد تتأخر حتى ساعة في حالات نادرة؛ إيقاف الحساب يُلغي الجلسات فورًا).

## لوحة مالك المنصة (Platform Super Admin) والاشتراكات

المسار: `/admin` (نفس صفحة الدخول). صفحات جديدة: `/admin/clinics` و`/admin/clinics/[id]` و`/admin/plans` و`/admin/payments`.

**مبدأ التصميم:** اللوحة تعرض وتنبّه وتسجّل فقط. لا يوجد قفل ولا إيقاف ولا قراءة-فقط ولا أي تغيير في صلاحيات العيادات بسبب الاشتراك أو الحالة، ولا مهام مجدولة. حالة العيادة (بانتظار الدفع، نشطة، منتهية، موقوفة، مرفوضة، مؤرشفة) **علامة إدارية** تغيّرها أنت يدويًا بسبب إجباري يُسجَّل في `platformAudit` (من، متى، لماذا). العيادات القديمة بلا حالة تُعرض «نشطة» ولا يتغيّر فيها شيء. العيادة الجديدة من `/register` تُسجَّل بحالة «بانتظار الدفع» كعلامة فقط وتعمل كالمعتاد.

**إنشاء حساب المالك (مرة واحدة):**
1. Firebase Console ← Authentication ← Add user: اكتب البريد وكلمة المرور التي تختارها (لا تستخدم «إنشاء حساب» في الموقع لأنه سينشئ عيادة).
2. على جهازك مع `.env.local` الذي فيه مفاتيح `FIREBASE_ADMIN_*`: `node --env-file=.env.local scripts/set-admin.mjs your@email.com`
3. سجّل الخروج والدخول؛ سيحوّلك الموقع تلقائيًا إلى `/admin`.

**ما الذي يُخزَّن:** `platformPlans` (الباقات التي تنشئها أنت، لا توجد باقات افتراضية)، `clinicSubscriptions` (لقطة من الباقة + تاريخ البداية والنهاية بقرارك)، `payments` (لا تُعدَّل ولا تُحذف: تأكيد أو إلغاء بسبب)، `platformAudit` (سجل لا يُعدَّل). كلها تُكتب من السيرفر بصلاحية الأدمن فقط، وقواعد Firestore الحالية ترفض أي وصول مباشر إليها من المتصفح، **فلا حاجة لتغيير القواعد أو الفهارس لهذه الميزة**.

**غير متاح (غير موجود في المنتج، لذلك لا يُعرض ولا يُخترع):** الموظفون، الفروع، إيرادات ومصروفات العيادات الداخلية. بوابة الدفع غير منفّذة؛ الدفعة فيها `provider`/`providerRef` لإضافتها لاحقًا. الحذف النهائي للعيادات وإنشاء عيادة من اللوحة غير منفّذين في هذه النسخة (الأرشفة تسجيل حالة فقط).
