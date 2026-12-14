/**
 * The eight customer videos (seen-customer-videos-task.md, phase 3), step by step,
 * from docs/tasks/reference/seen-customer-videos/scenarios.js. Each locator was
 * checked against its component on 14 December; the changes from the reference:
 *  - 2: the activity is already «خياطة رجالية» (DEFAULT_VERTICAL), so it is pointed at,
 *       not picked; step 4 types the invoice message (#onboarding-invoiceDefaults).
 *  - 4: a guard's warning waits until the field is left (useMeasureGuard), so the
 *       pointer leaves «الطول» before the pause; the measures are centimetres.
 *  - 5: the piece page closes with «موافق» (orders.line_page.ok); there is no «رجوع».
 *  - 6: the order starts at «خياطة»; after the tracking page the orders page is
 *       opened again (a full page load closes the details).
 *  - 7: a shop without the selling screen opens its shift on the page («افتح الوردية»
 *       then ShiftManager), not in a window; the drawer's window is «إدارة صندوق
 *       النقدية والدرج» with «سحب نقدي (مصروفات)».
 *  - 8: the role and the branch are chosen as in e2e/golden/03-add-staff.spec.ts; the
 *       assistant's step runs only when its button shows (founder question 2).
 *  - 7's third caption names the button in full: «حركة الدرج النقدية» (sales.cash_operations).
 * Captions: 4 to 6 per video, 9 words at most, the interface's own words (scenarios.test.ts).
 */
import type { Locator, Page } from '@playwright/test';

export const OF = 8;

/** What scripts/videos/seed.ts gives the recorder (VIDEO_DEMO), all of it made up. */
export interface VideoDemo {
  ownerEmail: string;
  ownerPassword: string;
  newName: string;
  newEmail: string;
  newPhone: string;
  newPassword: string;
  /** Video 6's order: its number, the label of its status now, its tracking token. */
  orderNo: string;
  orderStatusLabel: string;
  trackToken: string;
  /** Video 7: the opening amount, the withdrawal, and what the drawer should hold at the close. */
  openingCash: number;
  withdrawal: number;
  expectedCash: number;
}

export interface Helpers {
  page: Page;
  mobile: boolean;
  demo: VideoDemo;
  /** Shows caption i (and ends the one before). */
  cap(i: number): void;
  pause(ms: number): Promise<void>;
  /** The pointer travels to it and presses; `dispatch` for a drawing's part the mouse cannot reach exactly. */
  tap(target: Locator, opts?: { dispatch?: boolean }): Promise<void>;
  typeIn(target: Locator, text: string, delay?: number): Promise<void>;
  /** The pointer travels to it (the page scrolls it into view); no press. */
  scrollTo(target: Locator): Promise<void>;
  /** The order page's two tabs, on a narrow screen only. */
  orderTab(form: Locator, name: 'pieces' | 'pay'): Promise<void>;
  /** Presses it if it shows within `ms` (a window only some orders get). */
  tapIfShown(target: Locator, ms?: number): Promise<boolean>;
}

export interface Scenario {
  no: number;
  of: number;
  slug: string;
  title: string;
  next: string;
  /** 'new' signs up on camera; 'new-after-signup' signs up first, off camera; 'owner' is the demo shop's owner. */
  who: 'new' | 'new-after-signup' | 'owner';
  start: string | null;
  caps: string[];
  /** Captions whose step may be dropped when its feature is off (founder question 2). */
  optionalCaps?: number[];
  run(h: Helpers): Promise<void>;
}

const OPTION_SAVE = { exact: true } as const;

export const SCENARIOS: Scenario[] = [
  {
    no: 1, of: OF, slug: 'create-account', title: 'إنشاء حسابك في سين', next: 'إعداد محلك في 3 خطوات', who: 'new', start: '/login',
    caps: [
      'ادخل seentech.io واضغط «إنشاء حساب جديد»',
      'اكتب اسمك ورقم جوالك',
      'وبريدك الإلكتروني وكلمة مرور قوية: حروف وأرقام',
      'وافق على الشروط واضغط «إنشاء حساب»',
      'حسابك جاهز، نبدأ إعداد محلك',
    ],
    async run(h) {
      const p = h.page;
      h.cap(0); await h.pause(1400);
      const create = 'إنشاء حساب جديد';
      await h.tap(p.getByRole('button', { name: create }).or(p.getByRole('link', { name: create })).first());
      h.cap(1);
      await h.typeIn(p.getByLabel(/^الاسم الكامل/), h.demo.newName);
      await h.typeIn(p.getByLabel(/^رقم الجوال/), h.demo.newPhone, 90);
      h.cap(2);
      await h.typeIn(p.getByLabel(/^البريد الإلكتروني/), h.demo.newEmail, 55);
      await h.typeIn(p.getByLabel(/^كلمة المرور/).first(), h.demo.newPassword, 70);
      h.cap(3);
      await h.tap(p.getByRole('checkbox'));
      await h.tap(p.getByRole('button', { name: 'إنشاء حساب', exact: true }));
      await p.locator('#onboarding-shopName').waitFor({ timeout: 40_000 });
      h.cap(4); await h.pause(2600);
    },
  },
  {
    no: 2, of: OF, slug: 'shop-setup', title: 'إعداد محلك في 3 خطوات', next: 'تعرّف على سين', who: 'new-after-signup', start: null,
    caps: [
      'اكتب اسم محلك واختر نوع النشاط',
      'مسجل في الضريبة؟ اكتب رقمك الضريبي',
      'عنوان المحل ومدينته، والخريطة اختيارية',
      'لغة النظام والرسالة أسفل الفاتورة',
      '«إتمام الإعداد»، وبعدها رمز دخول من 4 أرقام',
      'وصلت للرئيسية، محلك جاهز',
    ],
    async run(h) {
      const p = h.page; const next = p.getByRole('button', { name: 'الخطوة التالية' });
      h.cap(0);
      await h.typeIn(p.locator('#onboarding-shopName'), 'مشغل الأناقة للخياطة الرجالية', 55);
      await h.scrollTo(p.getByText('خياطة رجالية', { exact: true }).first()); await h.pause(900);
      h.cap(1);
      await h.typeIn(p.locator('#onboarding-taxNumber'), '310000000000003', 70);
      await h.tap(next);
      h.cap(2);
      await h.typeIn(p.locator('#onboarding-address'), 'شارع العليا، حي المروج', 55);
      await h.typeIn(p.locator('#onboarding-city'), 'الرياض', 80);
      await h.scrollTo(p.getByTestId('onboarding-map-hint')); await h.pause(700);
      await h.tap(next);
      h.cap(3);
      await h.scrollTo(p.getByText('لغة واجهة النظام').first()); await h.pause(700);
      await h.typeIn(p.locator('#onboarding-invoiceDefaults'), 'شكراً لزيارتكم، نسعد بخدمتكم', 55);
      h.cap(4);
      await h.tap(p.getByRole('button', { name: 'إتمام الإعداد' }));
      await p.getByRole('heading', { name: 'إعداد أمان النظام' }).waitFor({ timeout: 40_000 });
      await h.typeIn(p.getByRole('textbox', { name: 'أدخل رمز الدخول الجديد (4 أرقام)' }), '4826', 160);
      await h.typeIn(p.getByRole('textbox', { name: 'تأكيد الرمز السري' }), '4826', 160);
      await h.tap(p.getByRole('button', { name: 'حفظ وتفعيل رمز الموظف' }));
      await p.getByRole('heading', { level: 2 }).first().waitFor({ timeout: 40_000 });
      h.cap(5); await h.pause(2600);
    },
  },
  {
    no: 3, of: OF, slug: 'quick-start', title: 'تعرّف على سين', next: 'أضف عميلك ومقاساته', who: 'owner', start: '/start',
    caps: [
      '«الوصول السريع» يفتح أهم الأدوات بضغطة',
      'ابحث برقم الطلب أو جوال العميل',
      '«طلبات اليوم»: المطلوب اليوم والمتأخر',
      'كل الأقسام في القائمة الجانبية',
      '«أكمل إعداد حسابك» يوريك وش باقي',
    ],
    async run(h) {
      const p = h.page;
      const search = p.getByRole('searchbox', { name: 'بحث برقم الطلب أو جوال العميل' });
      h.cap(0); await h.scrollTo(p.locator('[data-testid="quick-start"] [data-tool]').first()); await h.pause(2200);
      h.cap(1);
      await h.typeIn(search, '0550000101', 110);
      await h.pause(1500);
      await search.fill('');
      h.cap(2);
      await h.tap(p.locator('[data-tool="today_orders"]'));
      await p.getByTestId('orders-due-today').waitFor({ timeout: 20_000 }); await h.pause(1800);
      h.cap(3);
      if (h.mobile) await h.tap(p.locator('[data-tour="mobile-menu-btn"]'));
      else await h.scrollTo(p.locator('#tour-sidebar'));
      await h.pause(2200);
      if (h.mobile) { await p.keyboard.press('Escape'); await h.pause(400); }
      h.cap(4);
      await h.tap(p.getByTestId(h.mobile ? 'quick-start-link-bar' : 'quick-start-link-sidebar'));
      await h.scrollTo(p.getByText('أكمل إعداد حسابك').first()); await h.pause(2400);
    },
  },
  {
    no: 4, of: OF, slug: 'add-customer', title: 'أضف عميلك ومقاساته', next: 'أول طلب', who: 'owner', start: '/customers',
    caps: [
      'اكتب اسم العميل ورقم جواله',
      'سجّل مقاساته بالسنتيمتر',
      'رقم غريب؟ سين ينبهك قبل الحفظ',
      'أضف تفضيلاته: الرقبة والتفصيل',
      'احفظ، ومقاساته تنزل في كل طلب',
    ],
    async run(h) {
      const p = h.page;
      await h.tap(p.getByRole('button', { name: 'إضافة عميل جديد' }).first());
      const form = p.locator('form[data-customer-form]');
      h.cap(0);
      await h.typeIn(form.getByLabel(/الاسم الكامل/), 'عبدالرحمن الحربي');
      await h.typeIn(form.getByLabel(/رقم الهاتف/), '0550000104', 90);
      h.cap(1);
      await h.tapIfShown(form.locator('[data-tab="measures"]'), 800);
      await h.typeIn(form.getByLabel('الكتف', { exact: true }), '46', 140);
      await h.typeIn(form.getByLabel('الصدر', { exact: true }), '104', 140);
      h.cap(2);
      const length = form.getByLabel('الطول', { exact: true });
      await h.typeIn(length, '3', 140);
      await h.tap(form.getByLabel('الكتف', { exact: true })); // leaving «الطول» shows its warning
      await h.pause(2000);
      await length.fill('');
      await h.typeIn(length, '145', 140);
      h.cap(3);
      await h.tapIfShown(form.locator('[data-tab="figure"]'), 800);
      const prefs = form.locator('[data-measure-panel]');
      await h.tap(prefs.locator('[data-zone="neck"]').first(), { dispatch: true });
      const neck = p.getByRole('dialog', { name: 'تفضيلات الرقبة' });
      await h.tap(neck.getByRole('button', { name: 'قلاب', exact: true }));
      await h.tap(neck.getByRole('button', { name: 'تم', exact: true }));
      await h.tap(prefs.locator('[data-zone="cutting"]').first(), { dispatch: true });
      const cut = p.getByRole('dialog', { name: 'تفضيلات التفصيل' });
      await h.tap(cut.getByRole('button', { name: 'سعودي', exact: true }));
      await h.tap(cut.getByRole('button', { name: 'تم', exact: true }));
      h.cap(4);
      await h.tap(form.getByRole('button', { name: 'حفظ', ...OPTION_SAVE }));
      await p.waitForURL(/\/customers$/, { timeout: 20_000 });
      await h.pause(2600);
    },
  },
  {
    no: 5, of: OF, slug: 'first-order', title: 'أول طلب', next: 'من الخياطة إلى التسليم', who: 'owner', start: '/orders',
    caps: [
      'اختر العميل من فوق',
      'أضف القطعة والقماش والسعر',
      'حدد موعد التسليم',
      'راجع مقاسات القطعة وتفضيلاتها',
      'سجّل العربون وطريقة الدفع',
      'احفظ، والفاتورة تطلع مع الطلب',
    ],
    async run(h) {
      const p = h.page;
      await h.tap(p.getByText('إنشاء طلب جديد').first());
      const form = p.getByRole('region', { name: 'إنشاء طلب جديد' });
      h.cap(0);
      await h.typeIn(form.getByRole('combobox', { name: 'العميل' }), 'محمد', 120);
      await h.tap(p.getByRole('listbox', { name: 'العميل' }).getByRole('option').filter({ has: p.getByText('محمد الدوسري', { exact: true }) }).first());
      h.cap(1);
      await h.orderTab(form, 'pieces');
      await h.tap(form.getByRole('button', { name: 'اختر قماش...' }));
      await h.tap(p.getByRole('option', { name: /قطن ياباني أبيض/ }).first());
      await h.typeIn(form.getByRole('spinbutton', { name: 'سعر القطعة' }), '150', 150);
      h.cap(2);
      await h.orderTab(form, 'pay');
      await h.tap(form.getByRole('button', { name: /اختر التاريخ/ }));
      await h.tap(p.getByRole('button', { name: 'اليوم' }));
      h.cap(3);
      await h.orderTab(form, 'pieces');
      await h.tap(form.getByRole('button', { name: 'المقاسات والتفضيلات' }).first());
      const piece = p.getByRole('region', { name: /^المقاسات والتفضيلات: / }).first();
      await piece.waitFor({ timeout: 20_000 });
      await h.pause(2600);
      await h.tap(piece.getByRole('button', { name: 'موافق', exact: true }));
      await form.waitFor({ timeout: 20_000 });
      h.cap(4);
      await h.orderTab(form, 'pay');
      await h.typeIn(form.getByRole('spinbutton', { name: 'المدفوع الآن' }), '50', 150);
      await h.tap(form.locator('[data-paid-with]').getByRole('button', { name: 'نقدي' }));
      h.cap(5);
      await h.tap(form.getByRole('button', { name: 'تأكيد وإنشاء الطلب' }));
      await p.getByRole('region', { name: 'حُفظ الطلب' }).waitFor({ timeout: 30_000 });
      await h.pause(2800);
    },
  },
  {
    no: 6, of: OF, slug: 'order-to-delivery', title: 'من الخياطة إلى التسليم', next: 'الصندوق والوردية', who: 'owner', start: '/orders',
    caps: [
      'كل طلب يمشي بحالاته: قص، خياطة، جاهز',
      'جهز؟ غيّره لـ«جاهز للاستلام»',
      'وتقدر ترسل للعميل رسالة جاهزة بالواتساب',
      'العميل يتابع طلبه من رابط التتبع',
      '«تم التسليم»، واستلم الباقي',
      'الفاتورة جاهزة للطباعة أو الإرسال',
    ],
    async run(h) {
      const p = h.page;
      const search = p.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...');
      const details = p.getByRole('dialog', { name: 'تفاصيل الطلب' });
      const openOrder = async () => {
        await h.typeIn(search, h.demo.orderNo, 140);
        await h.tap(p.getByRole('button', { name: 'التفاصيل' }).first());
        await details.waitFor({ timeout: 20_000 });
      };
      h.cap(0); await h.scrollTo(p.locator('#tour-orders-tabs')); await h.pause(2000);
      await openOrder();
      h.cap(1);
      await h.tap(details.getByRole('button', { name: h.demo.orderStatusLabel, exact: true }));
      await h.tap(p.getByRole('option', { name: 'جاهز للاستلام' }));
      await h.tapIfShown(p.getByRole('button', { name: 'كمّل على أي حال' }));
      await h.tapIfShown(p.getByRole('dialog', { name: 'خصم القماش عند القص' }).getByRole('button', { name: 'خصم ونقل الطلب' }));
      const ready = p.getByRole('dialog', { name: 'الطلب جاهز' });
      await ready.waitFor({ timeout: 20_000 });
      h.cap(2); await h.pause(2400);
      await h.tap(ready.getByRole('button', { name: 'لاحقاً' })); // never the real WhatsApp
      h.cap(3);
      await p.goto(`/track/${h.demo.trackToken}`);
      await p.getByText('طلبك جاهز للاستلام').first().waitFor({ timeout: 20_000 });
      await h.pause(2800);
      await p.goto('/orders');
      await openOrder();
      h.cap(4);
      await h.tap(details.getByRole('button', { name: 'جاهز للاستلام', exact: true }));
      await h.tap(p.getByRole('option', { name: 'تم التسليم' }));
      const pay = p.getByRole('dialog', { name: 'استكمال الدفع' });
      await h.tap(pay.getByRole('button', { name: 'شبكة' }));
      await h.tap(pay.getByRole('button', { name: 'تأكيد الدفع والاستلام' }));
      await pay.waitFor({ state: 'hidden', timeout: 20_000 });
      h.cap(5);
      await p.keyboard.press('Escape');
      await details.waitFor({ state: 'hidden', timeout: 10_000 });
      await h.tap(p.locator('#tour-orders-tabs').getByRole('button', { name: 'المنتهية' }));
      await search.fill(h.demo.orderNo);
      const row = p.locator('.group', { has: p.getByText(`#${h.demo.orderNo}`, { exact: true }) }).first();
      await h.tap(row.getByTitle('استعراض الفاتورة'));
      await p.locator('#print-area').first().waitFor({ timeout: 20_000 });
      await h.pause(3000);
    },
  },
  {
    no: 7, of: OF, slug: 'cash-and-shift', title: 'الصندوق والوردية', next: 'فريقك وتقاريرك', who: 'owner', start: '/sales',
    caps: [
      'أول اليوم افتح الوردية بمبلغ الدرج',
      'الدفعات النقدية تنضاف للدرج لحالها',
      'سحب أو إيداع؟ سجّله من «حركة الدرج النقدية»',
      'آخر اليوم أغلق الوردية وعدّ الدرج',
      'التقرير يوضح المتوقع والمعدود والفرق',
    ],
    async run(h) {
      const p = h.page;
      h.cap(0);
      await h.tap(p.getByRole('button', { name: 'افتح الوردية', exact: true }));
      await h.typeIn(p.getByRole('spinbutton', { name: 'رصيد الصندوق الافتتاحي (كاش)' }), String(h.demo.openingCash), 160);
      await h.tap(p.getByRole('button', { name: 'تأكيد وفتح الوردية' }));
      h.cap(1);
      await h.scrollTo(p.getByText('الرصيد الافتتاحي').first());
      await h.pause(2600);
      h.cap(2);
      await h.tap(p.getByRole('button', { name: 'حركة الدرج النقدية' }).first());
      const drawer = p.getByRole('dialog', { name: 'إدارة صندوق النقدية والدرج' });
      await h.tap(drawer.getByRole('button', { name: /سحب نقدي/ }).first());
      await h.typeIn(drawer.getByPlaceholder('0.00').first(), String(h.demo.withdrawal), 160);
      await h.typeIn(drawer.getByPlaceholder('أدخل سبباً تفصيلياً للعملية...'), 'مصاريف', 90);
      await h.tap(drawer.getByRole('button', { name: 'تأكيد تسجيل السحب النقدي' }));
      if (await drawer.isVisible()) { await h.pause(900); await p.keyboard.press('Escape'); }
      await drawer.waitFor({ state: 'hidden', timeout: 10_000 });
      h.cap(3);
      await h.tap(p.getByRole('button', { name: 'إغلاق الوردية' }).first());
      const close = p.getByRole('dialog', { name: 'إغلاق الوردية' });
      await h.typeIn(close.getByRole('spinbutton').first(), String(h.demo.expectedCash), 160);
      await h.tap(close.getByRole('button', { name: 'تأكيد وإغلاق الوردية' }));
      h.cap(4); await h.pause(3200);
    },
  },
  {
    no: 8, of: OF, slug: 'team-and-reports', title: 'فريقك وتقاريرك', next: 'سين معك من أول طلب', who: 'owner', start: '/settings?tab=staff',
    caps: [
      'أضف موظفك واختر دوره: كاشير أو خياط',
      'كل موظف يدخل برمزه، ويشوف شغله بس',
      '«التقارير»: مبيعاتك وطلباتك بأي فترة',
      'الإقرار الضريبي جاهز من تبويب الضريبة',
      'عندك سؤال؟ اسأل المساعد الذكي',
    ],
    optionalCaps: [4],
    async run(h) {
      const p = h.page;
      h.cap(0);
      await h.tap(p.getByRole('button', { name: 'إضافة موظف' }).first());
      await p.getByRole('heading', { name: 'إضافة موظف جديد' }).waitFor({ timeout: 20_000 });
      await h.typeIn(p.getByLabel('الاسم الكامل'), 'ياسر القحطاني');
      await h.tap(p.getByRole('button', { name: 'اختر الدور...' }));
      await h.tap(p.getByRole('option', { name: /خياط/ }).first());
      await h.tap(p.getByRole('button', { name: 'اختر الفرع...' }));
      await h.tap(p.getByRole('option', { name: /الفرع الرئيسي/ }).first());
      await h.typeIn(p.getByPlaceholder('+966500000000'), '0550000108', 90);
      h.cap(1);
      await h.typeIn(p.getByPlaceholder('****'), '4826', 160);
      await h.tap(p.getByRole('button', { name: 'تأكيد الإضافة' }));
      await p.getByRole('heading', { name: 'إضافة موظف جديد' }).waitFor({ state: 'hidden', timeout: 20_000 });
      await h.pause(1600);
      h.cap(2);
      await p.goto('/reports'); await p.locator('#tab-btn-general').waitFor({ timeout: 20_000 });
      await h.scrollTo(p.getByRole('heading', { name: 'قراءات الفترة' })); await h.pause(2400);
      h.cap(3);
      await h.tap(p.locator('#tab-btn-vat'));
      await p.getByTestId('vat-return-due').waitFor({ timeout: 20_000 }); await h.pause(2400);
      // Founder question 2: only when the assistant is on for the shop.
      const assistant = p.locator('#tour-ai-fab');
      if (await assistant.isVisible().catch(() => false)) {
        h.cap(4);
        await h.tap(assistant);
        await h.pause(2800);
      }
    },
  },
];

export const scenarioByNo = (no: number): Scenario => {
  const s = SCENARIOS.find((x) => x.no === no);
  if (!s) throw new Error(`no video ${no} (1 to ${OF})`);
  return s;
};

/** «seen-05-first-order» */
export const videoName = (s: Pick<Scenario, 'no' | 'slug'>): string => `seen-${String(s.no).padStart(2, '0')}-${s.slug}`;
