// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import BlogAdminScreen from './BlogAdminScreen';
import SitePagesEditor from './SitePagesEditor';

// seen-seo-home-landing-pages-task.md, phase 6: the «الصفحات» tab.
const { mockGetSession } = vi.hoisted(() => ({ mockGetSession: vi.fn() }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { getSession: mockGetSession } } }));

const PAGES = [
  { key: 'home', path: '/', name: 'منصة سين', kind: 'home' },
  { key: 'mens', path: '/mens-tailoring-software', name: 'برنامج محل خياطة رجالي', kind: 'landing' },
  { key: 'womens', path: '/womens-tailoring-software', name: 'نظام مشغل نسائي', kind: 'waitlist' },
];
const MENS = {
  key: 'mens', name: 'برنامج محل خياطة رجالي', path: '/mens-tailoring-software', kind: 'landing', keyword: 'برنامج محل خياطة رجالي',
  fields: {
    title: 'عنوان قوقل', description: 'وصف قوقل', h1: 'عنوان الصفحة', intro: 'مقدمة الصفحة',
    sections: [{ heading: 'القسم الأول', body: 'نص الأول' }, { heading: 'القسم الثاني', body: 'نص الثاني' }],
    faq: [{ q: 'سؤال أول؟', a: 'جواب أول' }],
    related: ['مقالة-أولى'],
  },
  articles: ['مقالة-أولى', 'مقالة-ثانية'],
};

type Reply = { ok?: boolean; status?: number; body: unknown };
let replies: Record<string, Reply>;
let fetchMock: ReturnType<typeof vi.spyOn>;
const calls = (method: string, url: string) => (fetchMock.mock.calls as unknown as [string, RequestInit | undefined][]).filter(([u, init]) => u === url && (init?.method ?? 'GET') === method);

beforeEach(() => {
  mockGetSession.mockResolvedValue({ data: { session: { access_token: 'pages-token' } } });
  replies = {
    'GET /api/admin/site-pages': { body: { pages: PAGES, writesAllowed: true } },
    'GET /api/admin/site-pages/mens': { body: MENS },
    'PUT /api/admin/site-pages/mens': { body: { key: 'mens' } },
    'POST /api/admin/site-pages/mens/preview': { body: { html: '<h1>معاينة</h1>', problems: [] } },
    'POST /api/admin/blog/publish-now': { body: { ok: true } },
    'GET /api/admin/blog/articles': { body: { articles: [] } },
    'GET /api/admin/blog/status': { body: { github: { code: null, tokenExpiresAt: null }, lastPublishAt: null, sweepFailure: null, writesAllowed: true } },
  };
  fetchMock = vi.spyOn(global, 'fetch').mockImplementation(async (url: any, init?: any) => {
    const reply = replies[`${init?.method ?? 'GET'} ${url}`];
    if (!reply) throw new Error(`unexpected call: ${init?.method ?? 'GET'} ${url}`);
    return { ok: reply.ok !== false, status: reply.status ?? 200, json: async () => reply.body } as Response;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const openMens = async () => {
  render(<SitePagesEditor />);
  fireEvent.click(await screen.findByRole('button', { name: 'تعديل برنامج محل خياطة رجالي' }));
  return screen.findByTestId('site-page-form');
};

test('the list is the pages the server names, with no way to add or remove one', async () => {
  render(<SitePagesEditor />);
  expect(await screen.findByText('برنامج محل خياطة رجالي')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /^تعديل / })).toHaveLength(3);
  expect(screen.queryByRole('button', { name: /جديدة|إضافة|حذف/ })).toBeNull();
  expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer pages-token' });
});

test('a page opens in fields; its address, kind and keyword are shown and are not fields', async () => {
  const form = await openMens();
  expect((within(form).getByLabelText('العنوان الرئيسي في الصفحة (H1)') as HTMLInputElement).value).toBe('عنوان الصفحة');
  expect((within(form).getByLabelText('المقدمة') as HTMLTextAreaElement).value).toBe('مقدمة الصفحة');
  expect(within(form).getAllByLabelText('نص القسم')).toHaveLength(2);
  expect(within(form).getAllByLabelText('السؤال')).toHaveLength(1);
  const fixed = within(form).getByTestId('site-page-fixed');
  expect(fixed.textContent).toContain('/mens-tailoring-software');
  expect(fixed.textContent).toContain('صفحة هبوط');
  expect(fixed.querySelector('input, textarea, select')).toBeNull();
  const editable = [...form.querySelectorAll('input, textarea')].map((f) => (f as HTMLInputElement).value);
  expect(editable).not.toContain('/mens-tailoring-software');
  // No section or question is added or removed from here either.
  expect(within(form).queryByRole('button', { name: /قسم|سؤال|حذف|إضافة/ })).toBeNull();
});

test('a save sends the fields only, says it is saved, and goes back to the list', async () => {
  const form = await openMens();
  fireEvent.change(within(form).getAllByLabelText('نص القسم')[1], { target: { value: 'نص معدّل' } });
  fireEvent.change(within(form).getByLabelText('المقالة 2'), { target: { value: 'مقالة-ثانية' } });
  fireEvent.click(within(form).getByRole('button', { name: 'حفظ التعديلات' }));
  await waitFor(() => expect(calls('PUT', '/api/admin/site-pages/mens')).toHaveLength(1));
  const init = calls('PUT', '/api/admin/site-pages/mens')[0][1] as RequestInit;
  const sent = JSON.parse(init.body as string);
  expect(Object.keys(sent).sort()).toEqual(['description', 'faq', 'h1', 'intro', 'related', 'sections', 'title']);
  expect(sent.sections[1]).toEqual({ heading: 'القسم الثاني', body: 'نص معدّل' });
  expect(sent.related).toEqual(['مقالة-أولى', 'مقالة-ثانية']);
  expect(init.headers).toMatchObject({ Authorization: 'Bearer pages-token', 'Content-Type': 'application/json' });
  expect((await screen.findByRole('alert')).textContent).toContain('انحفظت «برنامج محل خياطة رجالي»');
  expect(screen.getByTestId('site-pages-list')).toBeTruthy();
});

test('a refused save shows each reason and keeps what was typed', async () => {
  replies['PUT /api/admin/site-pages/mens'] = { ok: false, status: 400, body: { error: 'x', problems: ['عبارة «معتمد من زاتكا» ممنوعة في صفحات الموقع، غيّر الصياغة', 'خانة العنوان فاضية'] } };
  const form = await openMens();
  fireEvent.change(within(form).getByLabelText('المقدمة'), { target: { value: 'برنامج معتمد من زاتكا' } });
  fireEvent.click(within(form).getByRole('button', { name: 'حفظ التعديلات' }));
  const problems = await screen.findByTestId('site-page-problems');
  expect(within(problems).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['عبارة «معتمد من زاتكا» ممنوعة في صفحات الموقع، غيّر الصياغة', 'خانة العنوان فاضية']);
  expect((screen.getByLabelText('المقدمة') as HTMLTextAreaElement).value).toBe('برنامج معتمد من زاتكا');
  expect(screen.queryByTestId('site-pages-list')).toBeNull();
});

test('the preview shows the page the server rendered and what a save would refuse, and saves nothing', async () => {
  replies['POST /api/admin/site-pages/mens/preview'] = { body: { html: '<h1>معاينة الصفحة</h1>', problems: ['فيه سؤال بدون نص أو بدون جواب'] } };
  const form = await openMens();
  fireEvent.click(within(form).getByRole('button', { name: 'معاينة' }));
  const frame = await screen.findByTitle('معاينة الصفحة') as HTMLIFrameElement;
  expect(frame.getAttribute('srcdoc')).toBe('<h1>معاينة الصفحة</h1>');
  expect(screen.getByTestId('site-page-problems').textContent).toContain('فيه سؤال بدون نص أو بدون جواب');
  expect(calls('PUT', '/api/admin/site-pages/mens')).toHaveLength(0);
});

test('on staging the save and the publish are off, and the screen says where to save from', async () => {
  replies['GET /api/admin/site-pages'] = { body: { pages: PAGES, writesAllowed: false } };
  const form = await openMens();
  expect(form.textContent).toContain('الحفظ والنشر من الموقع الأساسي فقط');
  expect((within(form).getByRole('button', { name: 'حفظ التعديلات' }) as HTMLButtonElement).disabled).toBe(true);
  expect((within(form).getByRole('button', { name: 'معاينة' }) as HTMLButtonElement).disabled).toBe(false);
});

test('«انشر الآن» starts the same one build as the articles', async () => {
  render(<SitePagesEditor />);
  fireEvent.click(await screen.findByRole('button', { name: 'انشر الآن' }));
  await waitFor(() => expect(calls('POST', '/api/admin/blog/publish-now')).toHaveLength(1));
  expect((await screen.findByRole('alert')).textContent).toContain('بدأ النشر');
});

test('the home page has no related articles to choose', async () => {
  replies['GET /api/admin/site-pages/home'] = { body: { ...MENS, key: 'home', name: 'منصة سين', path: '/', kind: 'home', fields: { ...MENS.fields, related: [] } } };
  render(<SitePagesEditor />);
  fireEvent.click(await screen.findByRole('button', { name: 'تعديل منصة سين' }));
  const form = await screen.findByTestId('site-page-form');
  expect(within(form).queryByLabelText('المقالة 1')).toBeNull();
});

// seen-landing-restore-design-task.md, phase 5: the sections the old design
// brought back, in fields under each section's name.
const card = (n: number) => ({ title: `عنوان ${n}`, text: `نص ${n}` });
const HOME_FIELDS = {
  slogan: 'من الفوضى إلى الوضوح', heroSecond: 'شوف كيف يشتغل', heroNote: '14 يوم تجربة',
  facts: [1, 2, 3, 4].map((n) => ({ value: `رقم ${n}`, label: `وصف ${n}` })),
  leads: { problem: 'تحت المشكلة', solution: 'تحت الحل', how: 'تحت الخطوات', faq: 'تحت الأسئلة' },
  dashboardNote: 'مثال توضيحي', midcta: 'جاهز؟',
  points: [[card(1), card(2)], [{ ...card(3), link: '/mens-tailoring-software' }], [card(4)]],
  industries: { title: 'الأنشطة', lead: 'تحت الأنشطة', items: [{ name: 'خياطة رجالية', text: 'ثياب', status: 'available', link: '/mens-tailoring-software' }, { name: 'محلات الأقمشة', text: 'أقمشة', status: 'soon' }] },
  why: { title: 'لماذا سين', lead: 'تحت لماذا', items: [card(5), card(6)] },
  security: { title: 'الأمان', lead: 'تحت الأمان', badges: [card(7)] },
  pricing: { badge: 'لأول 10 محلات', points: ['نقطة أولى', 'نقطة ثانية'], fine: 'سطر صغير' },
};
const HOME = {
  ...MENS, key: 'home', name: 'منصة سين', path: '/', kind: 'home',
  fields: { ...MENS.fields, related: [], sections: [1, 2, 3, 4].map((n) => ({ heading: `القسم ${n}`, body: `نص ${n}` })), home: HOME_FIELDS },
};
const openHome = async () => {
  replies['GET /api/admin/site-pages/home'] = { body: HOME };
  replies['PUT /api/admin/site-pages/home'] = { body: { key: 'home' } };
  render(<SitePagesEditor />);
  fireEvent.click(await screen.findByRole('button', { name: 'تعديل منصة سين' }));
  return screen.findByTestId('site-page-form');
};

test("the home page's own sections open in fields, grouped under each section's name", async () => {
  const form = await openHome();
  const groups = within(within(form).getByTestId('home-page-fields')).getAllByRole('group').map((g) => g.querySelector('legend')!.textContent);
  expect(groups).toEqual(['الواجهة', 'شريط الحقائق', 'شاشة المحل والشريط الأوسط', 'الأنشطة', 'لماذا سين', 'بطاقة السعر', 'الأمان', 'الأسئلة الشائعة']);
  expect((within(form).getByLabelText('الشارة فوق العنوان') as HTMLInputElement).value).toBe('من الفوضى إلى الوضوح');
  expect(within(form).getAllByLabelText(/^الخانة \d: الرقم$/)).toHaveLength(4);
  // The first three sections are their points; the fourth is still a paragraph.
  expect(within(form).queryByLabelText('نص القسم', { selector: '#site-page-section-0-body' })).toBeNull();
  expect((within(form).getAllByLabelText('نص القسم') as HTMLTextAreaElement[]).map((t) => t.id)).toEqual(['site-page-section-3-body']);
  const first = within(form).getByTestId('home-points-1');
  expect((within(first).getByLabelText('النقطة 2: العنوان') as HTMLInputElement).value).toBe('عنوان 2');
  expect((within(first).getByLabelText('النص تحت العنوان') as HTMLInputElement).value).toBe('تحت المشكلة');
  // No other page has them.
  cleanup();
  expect(within(await openMens()).queryByTestId('home-page-fields')).toBeNull();
});

test('what is fixed is shown, not offered: a link, a kind of work\'s state, how many items', async () => {
  const form = await openHome();
  expect(within(form).getByTestId('home-industry-1-fixed').textContent).toBe('الحالة: متاح الآن · تفتح /mens-tailoring-software (ثابت)');
  expect(within(form).getByTestId('home-industry-2-fixed').textContent).toBe('الحالة: قريباً · بدون رابط (ثابت)');
  expect(within(form).getByTestId('home-points-2').textContent).toContain('عنوان هذي النقطة رابط يفتح /mens-tailoring-software (الرابط ثابت).');
  expect(within(form).getByTestId('home-points-1').textContent).toContain('عدد النقاط ثابت (2)');
  const fields = within(form).getByTestId('home-page-fields');
  // Nothing adds or removes an item, and no box holds a link or a state.
  expect(within(fields).queryAllByRole('button')).toEqual([]);
  expect(within(fields).queryAllByRole('combobox')).toEqual([]);
  for (const box of within(fields).getAllByRole('textbox') as HTMLInputElement[]) expect(box.value).not.toMatch(/^\/|available|soon/);
});

test('a link that does not decode is shown as the file has it, and the form still opens', async () => {
  const points = [HOME_FIELDS.points[0], [{ ...card(3), link: '/خصم-100%' }], HOME_FIELDS.points[2]];
  replies['GET /api/admin/site-pages/home'] = { body: { ...HOME, fields: { ...HOME.fields, home: { ...HOME_FIELDS, points } } } };
  render(<SitePagesEditor />);
  fireEvent.click(await screen.findByRole('button', { name: 'تعديل منصة سين' }));
  const form = await screen.findByTestId('site-page-form');
  expect(within(form).getByTestId('home-points-2').textContent).toContain('رابط يفتح /خصم-100% (الرابط ثابت)');
});

test('a save sends the edited home fields with the rest', async () => {
  const form = await openHome();
  fireEvent.change(within(form).getByLabelText('نص الشريط الأوسط'), { target: { value: 'جاهز تشوف محلك؟' } });
  fireEvent.change(within(within(form).getByTestId('home-points-3')).getByLabelText('النقطة 1: النص'), { target: { value: 'نص جديد' } });
  fireEvent.change(within(form).getByLabelText('الشارة 1: العنوان'), { target: { value: 'اتصال مشفّر' } });
  fireEvent.change(within(form).getByLabelText('النقطة 2', { selector: '#home-pricing-point-2' }), { target: { value: 'تدريب الكاشير' } });
  fireEvent.click(within(form).getByRole('button', { name: 'حفظ التعديلات' }));
  await waitFor(() => expect(calls('PUT', '/api/admin/site-pages/home')).toHaveLength(1));
  const sent = JSON.parse(calls('PUT', '/api/admin/site-pages/home')[0][1]!.body as string);
  expect(sent.home).toEqual({
    ...HOME_FIELDS, midcta: 'جاهز تشوف محلك؟',
    points: [HOME_FIELDS.points[0], HOME_FIELDS.points[1], [{ title: 'عنوان 4', text: 'نص جديد' }]],
    security: { ...HOME_FIELDS.security, badges: [{ title: 'اتصال مشفّر', text: 'نص 7' }] },
    pricing: { ...HOME_FIELDS.pricing, points: ['نقطة أولى', 'تدريب الكاشير'] },
  });
  expect(sent.sections).toHaveLength(4);
});

test('the blog screen has two tabs: the articles first, the pages on a click', async () => {
  render(<BlogAdminScreen />);
  expect(screen.getByRole('tab', { name: 'المقالات' }).getAttribute('aria-selected')).toBe('true');
  expect(await screen.findByText('إدارة المقالات')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'الصفحات' }));
  expect(await screen.findByText('صفحات الموقع')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'الصفحات' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.queryByText('إدارة المقالات')).toBeNull();
});

// seen-blog-github-token-task.md, phase 1 items 4 and 5: the pages tab with a refused key.
test('a refused key: the reason and the fix on the pages tab, and save and publish now are off', async () => {
  render(<SitePagesEditor githubCode="BLOG-GH-AUTH" />);
  const card = await screen.findByTestId('blog-github-problem');
  expect(card).toHaveTextContent('BLOG_GITHUB_TOKEN');
  expect(card).toHaveTextContent('BLOG-GH-AUTH');
  expect(screen.getByRole('button', { name: 'انشر الآن' })).toBeDisabled();
});

test('opening a page GitHub refuses shows the Arabic reason, not GitHub\'s text', async () => {
  replies['GET /api/admin/site-pages/mens'] = { ok: false, status: 502, body: { error: 'ما قدرنا نوصل لـ GitHub. جرّب بعد شوي.', code: 'BLOG-GH-DOWN' } };
  render(<SitePagesEditor />);
  fireEvent.click(await screen.findByRole('button', { name: 'تعديل برنامج محل خياطة رجالي' }));
  expect(await screen.findByTestId('blog-github-problem')).toHaveTextContent('ما قدرنا نوصل لـ GitHub');
});

test('the blog screen reads the status once: the key\'s end above the tabs, and a refused key reaches the pages tab', async () => {
  replies['GET /api/admin/blog/status'] = { body: { github: { code: 'BLOG-GH-AUTH', tokenExpiresAt: null }, lastPublishAt: null, sweepFailure: null, writesAllowed: true } };
  render(<BlogAdminScreen />);
  fireEvent.click(await screen.findByRole('tab', { name: 'الصفحات' }));
  expect(await screen.findByTestId('blog-github-problem')).toHaveTextContent('BLOG-GH-AUTH');
  await waitFor(() => expect(screen.getByRole('button', { name: 'انشر الآن' })).toBeDisabled());
});
