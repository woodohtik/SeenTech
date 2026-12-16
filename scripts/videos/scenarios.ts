/**
 * The eight customer videos (seen-customer-videos-task.md, phase 3), step by step,
 * from docs/tasks/reference/seen-customer-videos/scenarios.js. Each locator was
 * checked against its component on 14 December; the changes from the reference:
 *  - 2: the activity is already «خياطة رجالية» (DEFAULT_VERTICAL), so it is pointed at,
 *       not picked; step 4 types the invoice message (#onboarding-invoiceDefaults).
 *  - 4: a guard's warning waits until the field is left (useMeasureGuard), so the
 *       pointer leaves «الطول» before the pause; the measures are centimetres.
 *  - 5: the measurements and the preferences are on the order's page, its one save is «حفظ الطلب»
 *       (seen-order-measure-inline-task.md: the video on the site is of before it, to be recorded again).
 *  - 6: the order starts at «خياطة»; after the tracking page the orders page is
 *       opened again (a full page load closes the details).
 *  - 7: a shop without the selling screen opens its shift on the page («افتح الوردية»
 *       then ShiftManager), not in a window; the drawer's window is «إدارة صندوق
 *       النقدية والدرج» with «سحب نقدي (مصروفات)».
 *  - 8: the role and the branch are chosen as in e2e/golden/03-add-staff.spec.ts; the
 *       assistant's step runs only when its button shows (founder question 2).
 *  - 7's third caption names the button in full: «حركة الدرج النقدية» (sales.cash_operations).
 * Captions: 4 to 6 per video (7 in video 5), 9 words at most, the interface's own words (scenarios.test.ts).
 * seen-customer-videos-fix-task.md: each step names its element (h.cap(i, target)), which its caption waits
 * for and its check looks for; the recorder keeps the time (timing.ts), so the steps say no pauses of their
 * own but a result's hold; the shop measures in inches (4 and 5); video 5 shows the three layouts; no page
 * is opened by its address mid-video (6's tracking page comes in a tab, 8's reports from the side menu).
 */
import type { Scenario } from './types';

export type { Helpers, Scenario, VideoDemo } from './types';

export const OF = 8;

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
      const create = 'إنشاء حساب جديد';
      const createButton = p.getByRole('button', { name: create }).or(p.getByRole('link', { name: create })).first();
      await h.cap(0, createButton);
      await h.pause(1500); // the button is gone once pressed: its moment comes first
      await h.tap(createButton);
      const name = p.getByLabel(/^الاسم الكامل/);
      await h.cap(1, name);
      await h.typeIn(name, h.demo.newName);
      await h.typeIn(p.getByLabel(/^رقم الجوال/), h.demo.newPhone);
      const email = p.getByLabel(/^البريد الإلكتروني/);
      await h.cap(2, email);
      await h.typeIn(email, h.demo.newEmail);
      await h.typeIn(p.getByLabel(/^كلمة المرور/).first(), h.demo.newPassword);
      const terms = p.getByRole('checkbox');
      await h.cap(3, terms);
      await h.tap(terms);
      await h.tap(p.getByRole('button', { name: 'إنشاء حساب', exact: true }));
      await h.cap(4, p.locator('#onboarding-shopName'));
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
      const shopName = p.locator('#onboarding-shopName');
      await h.cap(0, shopName);
      await h.typeIn(shopName, 'مشغل الأناقة للخياطة الرجالية');
      const activity = p.getByText('خياطة رجالية', { exact: true }).first();
      await h.spot(activity);
      const tax = p.locator('#onboarding-taxNumber');
      await h.cap(1, tax);
      await h.typeIn(tax, '310000000000003');
      await h.tap(next);
      const address = p.locator('#onboarding-address');
      await h.cap(2, address);
      await h.typeIn(address, 'حي المروج');
      await h.typeIn(p.locator('#onboarding-city'), 'الرياض');
      const map = p.getByTestId('onboarding-map-hint');
      await h.spot(map);
      await h.tap(next);
      await h.cap(3, p.getByText('لغة واجهة النظام').first());
      await h.typeIn(p.locator('#onboarding-invoiceDefaults'), 'شكراً لكم');
      const finish = p.getByRole('button', { name: 'إتمام الإعداد' });
      await h.cap(4, finish);
      await h.tap(finish);
      await p.getByRole('heading', { name: 'إعداد أمان النظام' }).waitFor({ timeout: 40_000 });
      const pin = p.getByRole('textbox', { name: 'أدخل رمز الدخول الجديد (4 أرقام)' });
      await h.spot(pin); // the button is gone: the code it asks for is the step now
      await h.typeIn(pin, '4826');
      await h.typeIn(p.getByRole('textbox', { name: 'تأكيد الرمز السري' }), '4826');
      await h.tap(p.getByRole('button', { name: 'حفظ وتفعيل رمز الموظف' }));
      const home = p.getByRole('heading', { level: 2 }).first();
      await home.waitFor({ timeout: 40_000 });
      await h.cap(5, home);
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
      const quick = p.getByTestId('quick-start');
      await h.cap(0, quick);
      await h.scrollTo(quick.locator('[data-tool]').first());
      await h.pause(3000);
      const search = p.getByRole('searchbox', { name: 'بحث برقم الطلب أو جوال العميل' });
      await h.cap(1, search);
      await h.typeIn(search, '0550000101');
      await h.pause(3000);
      await search.fill('');
      const today = p.locator('[data-tool="today_orders"]');
      await h.cap(2, today);
      await h.tap(today);
      const due = p.getByTestId('orders-due-today');
      await due.waitFor({ timeout: 20_000 });
      // The phone shows the filter at the bottom of its screen: the order it found (the seed's ready one, due today).
      await h.spot(h.mobile ? p.locator('div.group:visible').filter({ has: p.getByText(/^#\d+$/) }).first() : due);
      await h.pause(3000);
      const menu = p.locator('[data-tour="mobile-menu-btn"]');
      await h.cap(3, h.mobile ? menu : p.locator('#tour-sidebar'));
      if (h.mobile) await h.tap(menu);
      else await h.scrollTo(p.locator('#tour-sidebar'));
      await h.pause(3000);
      // The phone menu closes from its own ✕ (Escape does not), half under the top bar: pressed in place.
      if (h.mobile) await h.tap(p.locator('#tour-sidebar').getByRole('button', { name: 'إغلاق', exact: true }), { dispatch: true });
      const link = p.getByTestId(h.mobile ? 'quick-start-link-bar' : 'quick-start-link-sidebar');
      await h.cap(4, link);
      await h.tap(link);
      // Opened, so it shows what is left, as the words say.
      const setup = p.getByRole('button', { name: /^أكمل إعداد حسابك/ }).first();
      await h.tap(setup);
      await h.spot(setup.locator('xpath=ancestor::div[contains(@class,"border-b")][1]'));
      await h.pause(4000); // the list's items to read, and the video's 36 s
    },
  },
  {
    no: 4, of: OF, slug: 'add-customer', title: 'أضف عميلك ومقاساته', next: 'أول طلب', who: 'owner', start: '/customers',
    caps: [
      'اكتب اسم العميل ورقم جواله',
      'سجّل مقاساته بالإنش',
      'رقم غريب؟ سين ينبهك قبل الحفظ',
      'أضف تفضيلاته: الرقبة والتفصيل',
      'احفظ، ومقاساته تنزل في كل طلب',
    ],
    async run(h) {
      const p = h.page;
      await h.tap(p.getByRole('button', { name: 'إضافة عميل جديد' }).first());
      const form = p.locator('form[data-customer-form]');
      // A measure's label: «الكتف» on the wide row, «2. الكتف» on the phone's (the number is in the label there).
      const measure = (name: string) => form.getByLabel(new RegExp(`^(\\d+\\.\\s*)?${name}\\*?$`));
      const name = form.getByLabel(/الاسم الكامل/);
      await h.cap(0, name);
      await h.typeIn(name, 'عبدالرحمن الحربي');
      await h.typeIn(form.getByLabel(/رقم الهاتف/), '0550000104');
      if (h.mobile) await h.tapIfShown(form.locator('[data-tab="measures"]'), 800); // the phone's tabs only
      const length = measure('الطول');
      await h.cap(1, length);
      await h.typeIn(length, '58');
      await h.typeIn(measure('الكتف'), '18.5');
      await h.typeIn(measure('وسع الصدر'), '46');
      // A length of 5 inches: the guard warns once the field is left (useMeasureGuard), and the warning stays 2.5 s.
      await h.cap(2, length);
      await h.typeIn(length, '5');
      await length.blur();
      // The field is marked once left; its mark opens why.
      const mark = form.locator('[data-guard-mark]').first();
      await mark.waitFor({ state: 'visible', timeout: 10_000 });
      await h.tap(mark);
      const warning = p.locator('[data-guard-popover]').first();
      await warning.waitFor({ state: 'visible', timeout: 10_000 });
      await h.spot(warning);
      await h.pause(2500);
      await h.typeIn(length, '58');
      await length.blur();
      if (h.mobile) await h.tapIfShown(form.locator('[data-tab="figure"]'), 800);
      const prefs = form.locator('[data-measure-panel]');
      const neckZone = prefs.locator('[data-zone="neck"]').first();
      await h.cap(3, neckZone);
      await h.tap(neckZone, { dispatch: true });
      const neck = p.getByRole('dialog', { name: 'تفضيلات الرقبة' });
      await h.tap(neck.getByRole('button', { name: 'قلاب', exact: true }));
      await h.tap(neck.getByRole('button', { name: 'تم', exact: true }));
      await h.tap(prefs.locator('[data-zone="cutting"]').first(), { dispatch: true });
      const cut = p.getByRole('dialog', { name: 'تفضيلات التفصيل' });
      await h.tap(cut.getByRole('button', { name: 'سعودي', exact: true }));
      await h.tap(cut.getByRole('button', { name: 'تم', exact: true }));
      const save = form.getByRole('button', { name: 'حفظ', ...OPTION_SAVE });
      await h.cap(4, save);
      await h.tap(save);
      await p.waitForURL(/\/customers$/, { timeout: 20_000 });
      await h.spot(p.getByText('عبدالرحمن الحربي', { exact: true }).filter({ visible: true }).first()); // not the list's hidden copy
      await h.pause(1000); // the step's middle on the list, not on the page changing
    },
  },
  {
    no: 5, of: OF, slug: 'first-order', title: 'أول طلب', next: 'من الخياطة إلى التسليم', who: 'owner', start: '/orders',
    caps: [
      'اختر العميل من فوق',
      'أضف القطعة والقماش والسعر',
      'حدد موعد التسليم',
      'راجع مقاسات القطعة وتفضيلاتها',
      'اختر الشكل اللي يريحك: بيانات، رسومي، أو الاثنين',
      'سجّل العربون وطريقة الدفع',
      'احفظ، والفاتورة تطلع مع الطلب',
    ],
    async run(h) {
      const p = h.page;
      await h.tap(p.getByText('إنشاء طلب جديد').first());
      const form = p.getByRole('region', { name: 'إنشاء طلب جديد' });
      const customer = form.getByRole('combobox', { name: 'العميل' });
      await h.cap(0, customer);
      await h.typeIn(customer, 'محمد');
      await h.tap(p.getByRole('listbox', { name: 'العميل' }).getByRole('option').filter({ has: p.getByText('محمد الدوسري', { exact: true }) }).first());
      await h.orderTab(form, 'pieces');
      // The cloth's button by both its names: it says the cloth once one is chosen.
      const fabric = form.getByRole('button', { name: /^(اختر قماش\.\.\.|قطن ياباني أبيض)/ }).first();
      await h.cap(1, fabric);
      await h.tap(fabric);
      await h.tap(p.getByRole('option', { name: /قطن ياباني أبيض/ }).first());
      await h.spot(fabric);
      await h.typeIn(form.getByRole('textbox', { name: 'سعر القطعة' }), '150');
      await h.orderTab(form, 'pay');
      // The date's box, not its button: the button's name becomes the date once one is chosen.
      const when = form.locator('div', { has: p.getByText('التسليم', { exact: true }) }).last();
      await h.cap(2, when);
      await h.tap(form.getByRole('button', { name: /اختر التاريخ/ }));
      await h.tap(p.getByRole('button', { name: 'اليوم' }));
      await h.spot(when);
      await h.orderTab(form, 'measures');
      const fields = form.locator('[data-measure-fields]');
      await h.cap(3, fields);
      await h.spot(fields);
      await h.pause(2500);
      // The three layouts (ف3): each one's button, then what it shows; the shop measures in inches.
      const views = form.locator('[data-measure-views]');
      await h.cap(4, views);
      for (const name of [/^بيانات(?! ورسم)/, /^رسومي/, /^بيانات ورسم/]) {
        if (!(await h.tapIfShown(views.getByRole('tab', { name }), 2_000))) continue;
        await h.spot(fields);
        await h.pause(2500);
        if (name.source === '^رسومي') await form.getByText('الوحدة: إنش').first().waitFor({ timeout: 5_000 });
      }
      await h.orderTab(form, 'pay');
      const paid = form.getByRole('textbox', { name: 'المدفوع الآن' });
      await h.cap(5, paid);
      await h.typeIn(paid, '50');
      await h.tap(form.locator('[data-paid-with]').getByRole('button', { name: 'نقدي' }));
      const confirm = form.getByRole('button', { name: 'حفظ الطلب' });
      await h.cap(6, confirm);
      await h.tap(confirm);
      const saved = p.getByRole('region', { name: 'حُفظ الطلب' });
      await saved.waitFor({ timeout: 30_000 });
      await h.spot(saved);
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
      await h.cap(0, p.locator('#tour-orders-tabs'));
      await h.typeIn(search, h.demo.orderNo);
      // Its own card (the list may not have narrowed yet, and «2» is in other orders' dates and phones).
      const card = p.locator('div.group').filter({ has: p.getByText(`#${h.demo.orderNo}`, { exact: true }) }).first();
      await h.tap(card.getByRole('button', { name: 'التفاصيل' }).first());
      await details.waitFor({ timeout: 20_000 });
      const sewing = details.getByRole('button', { name: h.demo.orderStatusLabel, exact: true });
      await h.cap(1, sewing);
      await h.tap(sewing);
      await h.tap(p.getByRole('option', { name: 'جاهز للاستلام' }));
      // Skipping stages asks first, and the cloth may ask to be taken off the stock: each answered as it
      // comes, with no fixed wait for one that does not.
      const ready = p.getByRole('dialog', { name: 'الطلب جاهز' });
      const skip = p.getByRole('button', { name: 'كمّل على أي حال' });
      const cloth = p.getByRole('dialog', { name: 'خصم القماش عند القص' }).getByRole('button', { name: 'خصم ونقل الطلب' });
      for (let i = 0; i < 3; i++) {
        await ready.or(skip).or(cloth).first().waitFor({ timeout: 20_000 });
        if (await ready.isVisible()) break;
        await h.tap((await skip.isVisible()) ? skip : cloth);
      }
      // The customer's own link, in a tab beside the app: the shop's screen stays as it was behind it.
      const track = await h.openTab(`/track/${h.demo.trackToken}`);
      await h.cap(2, ready);
      await h.pause(2000);
      await h.tap(ready.getByRole('button', { name: 'لاحقاً' })); // never the real WhatsApp
      await h.cap(3, track.getByText('طلبك جاهز للاستلام').first());
      const readyButton = details.getByRole('button', { name: 'جاهز للاستلام', exact: true });
      await h.cap(4, readyButton);
      await h.tap(readyButton);
      await h.tap(p.getByRole('option', { name: 'تم التسليم' }));
      const pay = p.getByRole('dialog', { name: 'استكمال الدفع' });
      await h.tap(pay.getByRole('button', { name: 'شبكة' }));
      await h.tap(pay.getByRole('button', { name: 'تأكيد الدفع والاستلام' }));
      await pay.waitFor({ state: 'hidden', timeout: 20_000 });
      // The invoice opens by itself (seen-invoice-after-delivery-payment-task.md): Esc closes it, then the details.
      const opened = p.getByRole('dialog', { name: 'الفاتورة', exact: true });
      await opened.waitFor({ timeout: 20_000 });
      await p.keyboard.press('Escape');
      await opened.waitFor({ state: 'hidden', timeout: 10_000 });
      await p.keyboard.press('Escape');
      await details.waitFor({ state: 'hidden', timeout: 10_000 });
      const done = p.locator('#tour-orders-tabs').getByRole('button', { name: 'المنتهية' });
      await h.cap(5, done);
      await h.tap(done);
      await search.fill(h.demo.orderNo);
      const row = p.locator('.group', { has: p.getByText(`#${h.demo.orderNo}`, { exact: true }) }).first();
      // The phone card's button says «الفاتورة»; the wide row's is an icon titled «استعراض الفاتورة».
      await h.tap(h.mobile ? row.getByRole('button', { name: 'الفاتورة', exact: true }) : row.getByTitle('استعراض الفاتورة'));
      const invoice = p.locator('#print-area').first();
      await invoice.waitFor({ timeout: 20_000 });
      await h.spot(invoice);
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
      const openShift = p.getByRole('button', { name: 'افتح الوردية', exact: true });
      await h.cap(0, openShift);
      await h.tap(openShift);
      const opening = p.getByRole('textbox', { name: 'رصيد الصندوق الافتتاحي (كاش)' });
      await h.spot(opening); // the button is gone: the amount it asks for is the step now
      await h.typeIn(opening, String(h.demo.openingCash));
      await h.tap(p.getByRole('button', { name: 'تأكيد وفتح الوردية' }));
      await h.cap(1, p.getByText(/صندوق الكاش/).first()); // the drawer's total in the shift's bar
      const drawerButton = p.getByRole('button', { name: 'حركة الدرج النقدية' }).first();
      await h.cap(2, drawerButton);
      await h.tap(drawerButton);
      const drawer = p.getByRole('dialog', { name: 'إدارة صندوق النقدية والدرج' });
      await h.tap(drawer.getByRole('button', { name: /سحب نقدي/ }).first());
      await h.typeIn(drawer.getByPlaceholder('0.00').first(), String(h.demo.withdrawal));
      await h.typeIn(drawer.getByPlaceholder('أدخل سبباً تفصيلياً للعملية...'), 'مصاريف');
      await h.tap(drawer.getByRole('button', { name: 'تأكيد تسجيل السحب النقدي' }));
      if (await drawer.isVisible()) { await h.pause(900); await p.keyboard.press('Escape'); }
      await drawer.waitFor({ state: 'hidden', timeout: 10_000 });
      const closeShift = p.getByRole('button', { name: 'إغلاق الوردية' }).first();
      await h.cap(3, closeShift);
      await h.tap(closeShift);
      const close = p.getByRole('dialog', { name: 'إغلاق الوردية' });
      await h.typeIn(close.getByRole('textbox').first(), String(h.demo.expectedCash));
      await h.tap(close.getByRole('button', { name: 'تأكيد وإغلاق الوردية' }));
      await h.cap(4, p.getByText('المتوقع', { exact: true }).first().locator('xpath=..')); // its card, with the amount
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
      const add = p.getByRole('button', { name: 'إضافة موظف' }).first();
      await h.cap(0, add);
      await h.tap(add);
      await p.getByRole('heading', { name: 'إضافة موظف جديد' }).waitFor({ timeout: 20_000 });
      await h.typeIn(p.getByLabel('الاسم الكامل'), 'ياسر القحطاني');
      await h.tap(p.getByRole('button', { name: 'اختر الدور...' }));
      await h.tap(p.getByRole('option', { name: /خياط/ }).first());
      await h.tap(p.getByRole('button', { name: 'اختر الفرع...' }));
      await h.tap(p.getByRole('option', { name: /الفرع الرئيسي/ }).first());
      await h.typeIn(p.getByPlaceholder('+966500000000'), '0550000108');
      const pin = p.getByPlaceholder('****');
      await h.cap(1, pin);
      await h.typeIn(pin, '4826');
      await h.tap(p.getByRole('button', { name: 'تأكيد الإضافة' }));
      await p.getByRole('heading', { name: 'إضافة موظف جديد' }).waitFor({ state: 'hidden', timeout: 20_000 });
      await h.spot(p.getByText('ياسر القحطاني', { exact: true }).first());
      // «التقارير» from the side menu (the phone's behind its button), as a shop opens it.
      if (h.mobile) await h.tap(p.locator('[data-tour="mobile-menu-btn"]'));
      const reports = p.locator('#tour-sidebar').getByRole('link', { name: /^التقارير/ }).first();
      await h.cap(2, reports);
      await h.tap(reports);
      await p.locator('#tab-btn-general').waitFor({ timeout: 20_000 });
      const period = p.getByRole('heading', { name: 'قراءات الفترة' });
      await h.scrollTo(period); await h.spot(period);
      const vat = p.locator('#tab-btn-vat');
      await h.cap(3, vat);
      await h.tap(vat);
      const due = p.getByTestId('vat-return-due');
      await due.waitFor({ timeout: 20_000 });
      await h.spot(due);
      // Founder question 2: only when the assistant is on for the shop.
      const assistant = p.locator('#tour-ai-fab');
      if (await assistant.isVisible().catch(() => false)) {
        await h.cap(4, assistant);
        await h.tap(assistant);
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
