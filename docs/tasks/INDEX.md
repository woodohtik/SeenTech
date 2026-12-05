# فهرس المهام — المرجع الواحد

`seen-stability-guardrails-task.md`، المرحلة 4. آخر تحديث: 25 نوفمبر 2026.

## القاعدة

- **قبل بدء أي مهمة** يحدّث Claude Code حالتها هنا.
- **«منتهي»** يعني:
  - كل معايير القبول ✅.
  - اختباراتها مكتوبة.
  - الفحص أخضر.
- **«في الإنتاج»** يعني أن آخر commit للمهمة جزء من `main` المنشور.

## أين الملفات

- `docs/tasks/`: ملفات المهام (`seen-*-task.md`).
- `docs/reviews/`: المراجعات والتقارير.
- `docs/founder/`: ملفات المؤسس (قوائم المتابعة، النماذج، الجداول).

**المستودع عام** (`github.com/woodohtik/SeenTech`). لذلك محتوى المجلدات الثلاثة **لا يدخل git**، ما عدا هذا الفهرس والملفات التي كانت محفوظة فيه من قبل (`.gitignore`). مهمة جديدة يضعها المؤسس في الجذر، ثم تُنقل هنا حين تبدأ.

## المهام

| الملف | الحالة | آخر commit | في الإنتاج | ملاحظة |
| --- | --- | --- | --- | --- |
| `seen-stability-guardrails-task.md` | **منتهية** على staging | staging | المراحل 2–6 نعم؛ المسارات 7–10 على staging | المسارات الذهبية العشرة في CI (19 اختباراً مع مسار الصور): الدخول؛ البيع والفاتورة؛ إضافة موظف وخياط؛ التتبع؛ طلب تفصيل بالقص والمكوّنات؛ الرصيد الافتتاحي وأرقام المشتريات؛ المرتجع؛ إقفال الوردية؛ الصلاحيات؛ الدخول بالرمز. كشفت 4 أخطاء وأُصلحت. على المؤسس: جعل فحص golden إلزامياً لـ main |
| `seen-merchant-trial-test-2026-11-26.md` | **منتهية** (المراحل 1–4 + المسارات الذهبية) | `91c7d61` في الإنتاج؛ بعده على staging | 1–4 نعم؛ إصلاحات المسارات الذهبية على staging | سيناريوهاتها في المسارات الذهبية 3–6 (11 اختباراً، كلها تمر). المسار 5 كشف خللين وأُصلحا على staging: نوع التفصيل والكتف لا يُحفظان في الطلب، ونافذة الطلب المفتوحة لا تتحدث بعد نقل المرحلة |
| `seen-order-images-upload-task.md` | **منتهية** على staging (عدا تجربة الأجهزة الحقيقية) | الإنتاج (28 نوفمبر، PR #5) | نعم | migrations `20270122000000` (bucket خاص) و`20270122000001` (`set_order_images`). المسار الذهبي 11: صورة 3000px بـ GPS ← WebP ≤ 300 ك.ب بلا EXIF وبلا رابط عام. على المؤسس/المراجع: آيفون وأندرويد والتوقيع على 5 صور حقيقية |
| `seen-product-variants-barcode-po-price-task.md` | **منتهية** على staging | الإنتاج (28 نوفمبر، PR #5) | نعم | 4 migrations `20270123000000`–`000003`. المسار الذهبي 12 أخضر. **قبل الإنتاج:** يشغّل المؤسس `scripts/release/barcode-duplicates-report.sql` على الإنتاج ويشوف التقرير (صفر على staging) |
| `seen-open-verticals-task.md` | **المرحلة 0 والموجات 1 و2 و3 في الإنتاج** (PR #6، #7، #8) | production | جزئياً | **النسائي:** المقاسات النسائية، خصوصية المقاسات، تاريخ المناسبة + مستعجل (ورسوم الاستعجال خدمة تنضاف تلقائياً)، المواعيد والبروفات مع تذكير واتساب، أنواع القطع وخياراتها حسب القطعة، القماش لكل قطعة من الإعدادات، المكوّنات تُخصم عند القص. **الأقمشة:** خطوة البيع بالطول، سعر الجملة والحد الائتماني، البواقي، ملصقات الباركود (50×30)، تتبع الطاقات (اختياري لكل قماش: طاقة لكل وحدة من أمر الشراء، البيع من الطاقة الممسوحة أو الأقدم، ملصق لكل طاقة). **مشترك:** الخدمات بسعر وبدون مخزون في نقطة البيع ونموذج الطلب. migrations `20270124000000`–`000010` في الإنتاج (postcheck 24/24). **الباقي:** تحويل `womens_tailoring` و`fabric_store` إلى `beta` (بموافقة المؤسس، لـ 3 محلات يختارها)، ثم الإنتاج بـ«ادفع». **غير داخل:** المرتجعات والبواقي لا تلمس الطاقات (الرصيد يتحرك كالعادة)، الخدمات في العروض (Quotes، الموجة 2)، التذكير كقالب واتساب يعدّله المحل، تقويم المواعيد اليومي **الموجة 2:** اسم النشاط «أثاث وتنجيد وستائر» (التطبيق وصفحة الهبوط والمدونة)، أنواع القطع وحقولها، الياردات المرجعية، المكوّنات عند «تنجيد»، حاسبة الستائر (مطابقة للحساب اليدوي، القماش العريض، طبقتين، حواف من الإعدادات)، قماش العميل بيد عاملة، الضمان في الفاتورة، صور قبل/بعد وحالة القطعة عند الاستلام، مرحلة «تركيب» اختيارية وسند تسليم بتوقيع العميل، **عروض الأسعار** بخيارات ورابط اعتماد وتحويل لطلب بعربون وطباعة PDF وزيارة قياس. migrations `20270125000000`–`000005` في الإنتاج (postcheck 15/15). **باقي الموجة 2:** `furniture` إلى `beta` بموافقة المؤسس. **الموجة 3:** مصفوفة المقاسات (حروف/أرقام/قائمة المحل، والأمتار لكل مقاس)، العميل الجهة (جهة اتصال، عناوين، شروط دفع) وقائمة المتأخرات، العروض بخصم كمية، رابط اعتماد التصميم (والطلب ما يتجاوز «اعتماد التصميم» بدونه أو بتجاوز المدير)، التسليم الجزئي بسندات لكل مقاس، قائمة الأشخاص (استيراد Excel، ملصق لكل قطعة، قائمة تحقق)، احتياج المواد قبل القص وأمر شراء بالنقص، «كرر الطلب». migrations `20270126000000`–`000005` في الإنتاج (postcheck 16/16). **غير داخل:** فاتورة جزئية مع كل تسليم (الفاتورة كاملة كما كانت؛ قرار لاحق لأنها تمس دوال الفوترة). **الباقي:** `specialty_clothing` إلى `beta` بموافقة المؤسس. |
| `seen-ui-responsive-alignment-audit-task.md` | **منتهية على staging** (عدا تجربة الأجهزة الحقيقية) | الإنتاج (28 نوفمبر، PR #5) | نعم | حارس التخطيط صار فحصاً إلزامياً في CI: 151 فشل ← 0. صفحة المقارنة `docs/responsive/report-2026-11-27.html`. صفوف المؤسس الأربعة متحاذية، الحقول 48، النوافذ حوار حقيقي (تركيز، Esc)، المساعد يختفي وقت النوافذ، الصفحة تتمرر على الجوال، أرقام بعمودين، بطاقات طلب مدمجة. **على المؤسس:** آيفون/أندرويد/آيباد (المعيار 8) |
| `seen-sentry-setup-task.md` | منتهي (ما تبقى خطوات المؤسس) | `52f947c` | نعم | التنبيهات، و2FA، وDPA، ونص سياسة الخصوصية: بانتظار المؤسس |
| `seen-blog-cta-to-signup-task.md` | منتهي | `4c17443` | نعم | |
| `seen-cutting-fabric-pos-orders-fix-task.md` | منتهي | `0db3424` | نعم (مع الهجرة) | |
| `seen-friendly-errors-everywhere-task.md` | منتهي | `c50a3a4` | نعم | يحل محل `seen-login-error-messages-task.md` |
| `seen-login-error-messages-task.md` | **ملغى، مستبدل بـ** `seen-friendly-errors-everywhere-task.md` | `7f8c28c` | نعم | نُفّذت مرحلته (شاشة الدخول) قبل الاستبدال |
| `seen-whatsapp-templates-task.md` | منتهي | `30fc0f1` | نعم (مع الهجرة) | |
| `seen-measurements-layout-fix-task.md` | منتهي | `369ac16` | نعم | |
| `seen-measurements-basic-advanced-task.md` | منتهي | `cdc4369` | نعم | |
| `seen-invoice-layout-settings-task.md` | منتهي | `f7192d5` | نعم | |
| `seen-search-appearance-task.md` | منتهي | `73be032` | نعم | |
| `seen-update-delivery-fix-task.md` | منتهي | `95ade80` | نعم | احذف كود الإنقاذ في `public/sw-extra.js` بعد 2 ديسمبر 2026 بطلب المؤسس |
| `seen-vercel-build-usage-task.md` | منتهي | `f5852d3` | نعم | |
| `seen-readiness-fixes-task.md` | منتهي | `a60ba7e` | نعم | التقرير الختامي في `docs/reviews/` |
| `seen-responsive-layout-task.md` | منتهي | `bc5cb78` | نعم | |
| `seen-permissions-fix-task.md` | منتهي | `bd996b7` | نعم | |
| `seen-verticals-readiness-task.md` | منتهي | `c7dd2cf` | نعم | |
| `seen-performance-first-open-login-task.md` | منتهي | `ac37b4f` | نعم | |
| `seen-tailoring-order-fabric-units-task.md` | منتهي | `88adf5c` | نعم | |
| `seen-security-fixes-task.md` | منتهي | دفعات `20270112000001`…`4` | نعم | المصدر `seen-security-audit-report-2026-11-22.md` |
| `seen-status-fix-regressions-task.md` | منتهي | `dd6de10` | نعم | اختبار رجوعه في `supabase/tests/regressions_test.sql` |
| `seen-cto-sprint4-design-quality-task.md` | منتهي | `7f232d0` | نعم | |
| `seen-cto-sprint4-permissions-task.md` | منتهي | `06e141d` | نعم | |
| `seen-cto-sprint2-pagination-task.md` | منتهي | `e473fc9` | نعم | |
| `seen-cto-sprint2-reports-engine-task.md` | منتهي | `f16bed5` | نعم | |
| `seen-cto-sprint1-financial-engine-task.md` | منتهي | `1727261` (PR #1) | نعم | |
| `seen-cto-sprint0-critical-fixes-task.md` | منتهي | `d00b539` | نعم | |
| `seen-pwa-update-detection-task.md` | منتهي، تكمّله `seen-update-delivery-fix-task.md` | `e7a2a00` | نعم | |
| `seen-fields-categories-referral-task.md` | منتهي | `f891876` | نعم | |
| `seen-blog-implementation-task.md` | منتهي (المدونة منشورة) | — | نعم | لا commit يذكره بالاسم |
| `seen-assistant-speed-task.md` | **لم يبدأ** | — | لا | جديد (25 نوفمبر) |
| `seen-free-daily-backup-task.md` | **لم يبدأ** | — | لا | جديد (25 نوفمبر). الإنتاج بلا نسخ احتياطية |
| `seen-ai-assistant-redesign-task.md` | غير مؤكد | — | — | لا commit يذكره بالاسم. يؤكده المؤسس |
| `seen-vercel-usage-round2-task.md` | **المراحل 2–5 في الإنتاج** (PR #9، 29 نوفمبر؛ Ignored Build Step مضبوط) | production | جزئياً | سكربت تجاهل البناء، تجميع المدونة وزر «انشر الآن»، Vercel ينشر `main` و`staging` فقط، قاعدة الدفع في `CLAUDE.md`. **على المؤسس:** قياس الأسبوع (المرحلة 1 ضبطها المؤسس، وIgnored Build Step مضبوط) |
| `seen-vercel-usage-print-agent-task.md` | **المرحلتان 1 و2 في الإنتاج** (PR #9، والمرحلة 4) | production | جزئياً | التخفيف من السيرفر (67.6 → 20.2 استعلام/دقيقة لوسيط خامل)، التنظيف في pg_cron، الاستماع المباشر من Supabase (وسيط 3.0.0 بنسختيه)، تنبيه «حدّث وسيط الطباعة». **على المؤسس:** بناء EXE الجديد وتوقيعه وتوزيعه. **المرحلة 3** (إيقاف المسار القديم) بعد 30 يوماً |
| `seen-split-large-files-task.md` | **المرحلة 0 والموجات A وB وC في الإنتاج** (PR #10، 30 نوفمبر). **مهلة الموجة D:** حتى 3 ديسمبر بلا أخطاء جديدة في Sentry. **الموجة D** (المنطق الحساس: الدفع وتحديث الحالة وتحميل البيانات وprintManager) بعد A–C في الإنتاج 3 أيام بلا أخطاء جديدة في Sentry، كما يقول الملف. **E** اختيارية | production | جزئياً | الأحجام: `server.ts` 3,417←337 (الهدف ≤400 ✅)، المخزون 4,177←966، العملاء 3,127←1,031، الطلبات 3,206←2,322، نقطة البيع 3,444←2,269، الموظفين 2,638←2,058، التقارير 2,116←1,220، الإعدادات 1,539←1,047. الأدوات: `check-routes` و`check-file-sizes` (في CI) و`check-moved` و`compare-screens` و`move-declarations` و`move-routes` و`extract-jsx`، والدليل `docs/refactor/HOW-TO-REVIEW.md`. **التجميد:** لا ملف مجمّد الآن. **على المؤسس:** «ادفع» لكل موجة، وإرسال فاتورة تجريبية لمحاكاة زاتكا على staging بعد الموجة B |
| `seen-measurement-templates-task.md` | **منتهية — في الإنتاج** (1 ديسمبر، PR #12) | production | CI 46537018128 أخضر؛ postcheck كله true | ثلاثة قوالب للمقاسات، مقاسات المحل وترتيبها، خيارات التفصيل كبيانات برسومات، ورقة مقاسات للطباعة. أسئلة المؤسس التسعة بافتراضاتها |
| `seen-referral-program-fix-unify-task.md` | **في الإنتاج** (1 ديسمبر، PR #13؛ postcheck كله true). **باقي على المؤسس:** تجربة المسار كاملاً على الإنتاج، ومراجعة رسالة واتساب | production | CI 46572750158 أخضر | الإحالة من صفحة الهبوط وقوقل والتصفح (الكود يُحفظ 30 يوماً)، دوال الشريك تقرأ الإعدادات، إحالة النفس، مكوّن واحد لصفحتي التاجر والشريك بألوان النظام، دخول الشريك بنفس شروط التاجر. أسئلة المؤسس الستة بافتراضاتها |
| `seen-figure-template-thobe-redesign-task.md` | **في الإنتاج** (2 ديسمبر، PR #14) | production | CI 46650335049 أخضر | ثوب احترافي جديد (لوحة 880×1000)، خانة كل مقاس فوق جزئه مع خط القياس، نفس الرسم في «بيانات ورسم» وورقة الطباعة، الجوال بأرقام على الثوب. أسئلة المؤسس الخمسة بافتراضاتها |
| `seen-splash-pickers-style-groups-google-signup-task.md` | **في الإنتاج** (2 ديسمبر، PR #14؛ postcheck كله true) | production | CI 46717137808 أخضر | شعار سين في شاشة التحميل، «إنشاء عميل» و«إضافة خياط» داخل القائمة، إخفاء مجموعة تفصيل كاملة، التسجيل بقوقل |
| `seen-full-live-audit-2026-12-02-task.md` | **في الإنتاج** (2 ديسمبر، PR #15؛ postcheck كله true) | production | CI 46784714073 أخضر | فحص حي كامل: عطل يمنع إكمال الإعداد للمحل المسجل في الضريبة، ونتائج الوظائف والتصميم وإمكانية الوصول |
| `seen-measurements-default-view-fields-style-on-order-task.md` | **في الإنتاج** (2 ديسمبر، PR #15؛ postcheck كله true) | production | CI 46802308831 أخضر | القالب الافتراضي يشتغل وينعيّن من زر، خيارات التفصيل في الطلب ورابط العميل فقط، لا «مقاسات متقدمة»، «طول الكم» و«وسع الرقبة» — **المرحلة 2 انعكست** (5 ديسمبر، بقرار المؤسس): تفضيلات التفصيل رجعت لصفحة العميل في `seen-customer-page-style-prefs-home-tab-task.md` |
| `seen-reports-by-role-study.md` | **المرحلة 1 في الإنتاج** (5 ديسمبر، PR #28؛ migration `20270209000000` على الإنتاج، طبّقها المؤسس 5 ديسمبر) -- دراسة بالافتراضيات الـ11؛ **المرحلة 2 بانتظار الدمج** (5 ديسمبر، على staging؛ migrations `20270210000000..02` على staging فقط): مدير الفرع على فرعه | staging | CI 47545195775 أخضر (52 مساراً ذهبياً، الحارس 0 فشل) | رئيسية وتقارير لكل وظيفة: تعريف «متأخر»، البطاقات بصلاحياتها، `reports.inventory`، مدير الفرع على فرعه، «شغلي» للخياط، الأرقام من الخادم |
| `seen-live-audit-round2-2026-12-02-task.md` | **في الإنتاج** (3 ديسمبر، PR #17) -- م1 ما تكرر عند القياس (staging والإنتاج)، يُقاس على جوال لاحقاً | — | — | أول فتح بعد إصدار يعلّق 35-87 ثانية، منتج جاهز بدون فئة، لوحة التحكم تحسب المرتجع، ونصوص إنجليزية وأزرار بدون أسماء |
| `seen-promotional-offers-task.md` | **في الإنتاج** (4 ديسمبر، PR #23) -- المراحل 1–9 بالافتراضيات الـ13 | `b81e368` | نعم | العروض الترويجية: خمسة أنواع يعرّفها المحل، والخادم يحسبها ويوزّعها على القطع. 5 migrations (20270208000000..04)، والفحص بعد النشر `scripts/release/promotional-offers-postcheck.sql` |
| `seen-order-page-no-scroll-task.md` | **في الإنتاج** (4 ديسمبر، PR #24) | — | — | «إنشاء طلب جديد» صفحة `/orders/new` بنفس التصميم، تستغل عرض المحتوى: 9 مقاسات، 3 مجموعات تفصيل، وعمود مبالغ ثابت من 1280 |
| `seen-order-page-look-saudi-names-task.md` | **في الإنتاج** (5 ديسمبر، PR #25) | — | — | «إنشاء طلب جديد» بشكل صفحة (PageHeader، أقسام بيضاء، شريط حفظ بعرض الصفحة)، وأسماء خيارات التفصيل السعودية (قلاب، حبة، حبتين…) |
| `seen-customer-page-style-prefs-home-tab-task.md` | **في الإنتاج** (5 ديسمبر، PR #26؛ وصفحة الطلب تنفتح من فوق بطلب المؤسس: PR #27) -- بالافتراضيات الـ8 | production | CI أخضر (الحارس 0 فشل، 50 مساراً ذهبياً) | «إضافة/تعديل عميل» صفحة `/customers/new` و`/customers/:id/edit`، تفضيلات التفصيل فيها بخمسة أجزاء (تنطوي لتحت ولليسار)، و«لوحة التحكم» تصير «الرئيسية» |
| `seen-style-drawings-redesign-task.md` | **في الإنتاج** (3 ديسمبر، PR #22) | — | — | 39 رسم جديد لخيارات التفصيل على 64×64 بحجم 56، و«قطري» في نوع التفصيل |
| `seen-live-audit-round5-2026-12-03-task.md` | **في الإنتاج** (3 ديسمبر، PR #21) -- الدوال الثلاث على الإنتاج وفحصها ناجح | — | — | الطلب الملغي يبقى عليه متبقي، «تسليم جزئي» ما يسجّل شي في الخياطة الرجالية، المواعيد ما لها مكان، ورابط المقاسات بالواتساب بس |
| `seen-live-audit-round4-2026-12-03-task.md` | **في الإنتاج** (3 ديسمبر، PR #20) -- الدالتين على الإنتاج وفحصهما ناجح | — | — | فاتورة ضريبية لمحل غير مسجّل، تقرير نهاية اليوم ما يطرح المرتجع ولا يشرح تحصيل الطلبات، تحويل عرض السعر يخلي التسليم اليوم ونقدي دايماً |
| `seen-live-audit-round3-2026-12-03-task.md` | **في الإنتاج** (3 ديسمبر، PR #18) -- فحص الدرج على الإنتاج ناجح، وسند نقدي بدون وردية مفتوحة يبقى مقبول بقرار المؤسس (فحص الدرج مع الوردية المفتوحة بس) | — | — | حساب المورد يعرض أرقام غلط بعد كل حركة، سند نقدي من درج فاضي، «(Owner)» في قائمة الموظفين، تنبيهات وبيانات ثابتة بالعربي في الأوردو، تاريخ السند بتوقيت غرينتش |
| `seen-scalability-task.md` | غير مؤكد | — | — | لا commit يذكره بالاسم. يؤكده المؤسس |
| `seen-marketing-videos-task.md` | غير مؤكد | — | — | خارج الكود |

## خطط ودراسات (ليست مهام تنفيذ)

| الملف | ملاحظة |
| --- | --- |
| `seen-infrastructure-plan.md` | خطة 12 شهراً (22 نوفمبر) |
| `seen-supabase-migration-study.md` | دراسة نقل قاعدة البيانات داخل السعودية |
| `seen-zatca-phase2-requirements.md` | متطلبات المرحلة الثانية من زاتكا |
| `seen-zatca-service-process.md` | |

## المراجعات والتقارير (`docs/reviews/`)

- **التقارير:** `seen-security-audit-report-2026-11-22.md`، `seen-readiness-final-report-2026-11-23.md`، `seen-readiness-review-2026-11-21.md`، `seen-launch-readiness-report.md`.
- **المراجعات:** `seen-status-review-2026-11-17.md`، `seen-shop-owner-review-2026-11-18.md`، `seen-cto-code-review-2026-11-13.md`، `seen-super-admin-dashboard-review.md`، `seen-tablet-mobile-ux-review.md`، `seen-deep-technical-audit.md`، `AUDIT_SUMMARY.md`، `seen-weekly-dev-report-2026-11-10.md`.
- **مراجعات الفريق التقني الكامل:** `مراجعة-الفريق-التقني-الكامل-*.md` (أربع).

## مهام أقدم (سبتمبر وأكتوبر 2026، في `docs/tasks/` من قبل)

| الملف | الحالة | آخر commit |
| --- | --- | --- |
| `seen-whatsapp-auto-send-task.md` | **ملغى**: توقف في المرحلة 2 (Baileys/Evolution غير رسمي)، والتطبيق باقٍ على روابط `wa.me`. بعده `seen-whatsapp-templates-task.md` | `7008a00` |
| `seen-whatsapp-api-integration-task.md` | **ملغى** مع ما سبقه (لا commit يذكره) | — |
| `seen-zatca-readiness-task.md` | منتهي | `575ddb9` |
| `seen-offline-coverage-and-performance-task.md` (+ `_1`) | منتهي | `ae88075` |
| `seen-offline-sync-architecture-task.md` | منتهي | `3be6690` |
| `seen-comprehensive-review-fixes-task.md` | منتهي | `89301b7` |
| `seen-master-backlog-and-structure.md`، `security-fix-tasklist.md` | منتهي | `26b2af4` |
| `seen-companion-app-task_1.md`، `seen-companion-app-android-task.md`، `seen-customer-app-design-upgrade-task.md`، `repair-tasklist-corrupted-files.md` | منتهي | `9c8fa2c`، `4f32698`، `f1808ec`، `3764425` |
| `seen-fault-isolation-task.md`، `seen-responsive-audit-task.md` | منتهي | `bb4ee50`، `09a54e1` |
| `seen-activate-verticals-task.md`، `seen-new-verticals-task.md` | غير مؤكد (التخصصات موجودة، ولا commit يذكرهما بالاسم) | — |
| `seen-smart-assistant-full-task.md`، `-data-access-`، `-multi-provider-` | غير مؤكد (المساعد موجود، ولا commit يذكرها بالاسم) | — |
| `seen-design-professionalization-task.md`، `seen-icon-replacement-task.md` | غير مؤكد | — |
| `seen-bmad-method-integration.md`، `seen-dev-tools-integration-task.md`، `seen-graphify-agentskills-integration.md`، `seen-superpowers-stage3-task.md` | أدوات تطوير، غير مؤكد | — |
