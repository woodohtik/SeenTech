# كيف تُراجَع خطوة تقسيم

من `seen-split-large-files-task.md`. القاعدة: **نقل فقط، بدون تغيير منطق.** كل commit يقسم ملفاً واحداً، ويُثبت بالأدوات التالية أن السطور التي انتقلت هي نفسها حرفياً.

## الأدوات

| الأداة | ماذا تثبت | الأمر |
| --- | --- | --- |
| **السطور المنقولة** | كل سطر حُذف من الملف الكبير رجع حرفياً (بغض النظر عن المسافة البادئة) في الملف الجديد. ما لم يرجع يُطبع: المتوقع فيه استيراد وتصدير وprops فقط | `node scripts/refactor/check-moved.mjs HEAD~1 HEAD --strict` |
| **الـ diff الملوّن** | نفس الشيء بالعين: السطور المنقولة تظهر باهتة | `git diff --color-moved=dimmed-zebra --color-moved-ws=allow-indentation-change HEAD~1 HEAD` |
| **مسارات السيرفر** | ترتيب مسارات Express ووسطاؤها كما كانت حرفياً (`docs/refactor/routes-baseline.txt`) | `npx vitest run scripts/check-routes.test.ts` |
| **سقف الأحجام** | لا ملف تجاوز سقفه، ولا ملف جديد تجاوز 800 سطر | `node scripts/check-file-sizes.mjs`، ثم `--tighten` بعد كل تقسيم ليُنزّل السقف |
| **الشاشات قبل وبعد** | كل شاشة تعرض نفس العناوين والأزرار والحقول والصفوف والنصوص (شجرة الوصول، مع إخفاء ما يتغير كل تشغيل: رقم النسخة، التواريخ، الأوقات، الأكواد العشوائية) | انظر أدناه |
| **حزمة السيرفر** | `server.ts` ينحزم ويُحمَّل في Vercel | `npm run build`، ثم `VERCEL=1 node -e "import('./server-build/server.cjs').then(m=>console.log(typeof m.default.default))"` يطبع `function` (هذا ما يقرأه `api/index.js`: `serverModule.default`) |

## الشاشات قبل وبعد

خطوة «Screens of the design table» في CI تعمل على فروع `ci/**`. تحفظ كل شاشة مرتين: صورة `.png` وشجرة الوصول `.yml`. المرجع محفوظ في `docs/refactor/baseline/`:
- **`screens/`:** أشجار التشغيل 46412991584 (commit `975c64c`، ومعها رابط مقاسات العميل). صوره في artifact ذاك التشغيل (`golden-screens`)، ولا تُحفظ في git (22 ميجا).
- **`layout-report.json`:** ملاحظات حارس التخطيط في نفس التشغيل (0 فشل، 72 تحذير).

بعد دفع الخطوة إلى `ci/golden`:

```
gh run download <run-id> --repo woodohtik/SeenTech -n golden-screens -D /tmp/after
gh run download <run-id> --repo woodohtik/SeenTech -n golden-layout -D /tmp/after-layout
node scripts/refactor/compare-screens.mjs docs/refactor/baseline/screens /tmp/after/<sha> --layout docs/refactor/baseline/layout-report.json /tmp/after-layout/report.json
```

النتيجة المطلوبة: **`SAME`**. أي سطر مختلف يُطبع، ويُقرأ قبل القبول. إذا كان الفرق مقصوداً (ميزة دخلت بين المرجع والخطوة، لا من التقسيم)، يُحدَّث المرجع في commit مستقل، ويُذكر السبب.

## قائمة التحقق (تُنسخ في وصف الـ commit أو الـ PR)

- [ ] ملف واحد فقط يُقسَم، والمسار الأصلي و`export default` وكل `export` باقين.
- [ ] `check-moved --strict` نجح، والسطور الجديدة استيراد وتصدير وprops فقط.
- [ ] `npm run lint` و`npm run test` و`npm run build` و`npm run size` كلها تنجح.
- [ ] كل المسارات الذهبية و`zz-layout-guard` خضراء، و`compare-screens` يقول `SAME`.
- [ ] **للسيرفر:** `check-routes` متطابق، والحزمة تُحمَّل (`typeof m.default.default` = `function`).
- [ ] `check-file-sizes --tighten` نزّل السقف للرقم الجديد.
- [ ] `graphify query` قبل التقسيم (قائمة «قد يتأثر» في الوصف)، و`graphify update .` بعده.

## ما يرفض الخطوة

- سطر منطق تغيّر، ولو كان «تحسيناً». التحسين في commit مستقل بعد التقسيم.
- `useState` انتقل في الموجات A–C (المسموح فقط في الموجة D، مع اختبار توصيف قبل النقل).
- Context جديد، أو تغيير اسم متغير.
- نافذة منقولة تُرسم في مكان آخر من الشجرة أو بشرط آخر.
