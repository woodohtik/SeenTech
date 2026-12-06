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
  { key: 'mens', path: '/برنامج-محل-خياطة-رجالي', name: 'برنامج محل خياطة رجالي', kind: 'landing' },
  { key: 'womens', path: '/نظام-مشغل-نسائي', name: 'نظام مشغل نسائي', kind: 'waitlist' },
];
const MENS = {
  key: 'mens', name: 'برنامج محل خياطة رجالي', path: '/برنامج-محل-خياطة-رجالي', kind: 'landing', keyword: 'برنامج محل خياطة رجالي',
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
  expect(fixed.textContent).toContain('/برنامج-محل-خياطة-رجالي');
  expect(fixed.textContent).toContain('صفحة هبوط');
  expect(fixed.querySelector('input, textarea, select')).toBeNull();
  const editable = [...form.querySelectorAll('input, textarea')].map((f) => (f as HTMLInputElement).value);
  expect(editable).not.toContain('/برنامج-محل-خياطة-رجالي');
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

test('the blog screen has two tabs: the articles first, the pages on a click', async () => {
  render(<BlogAdminScreen />);
  expect(screen.getByRole('tab', { name: 'المقالات' }).getAttribute('aria-selected')).toBe('true');
  expect(await screen.findByText('إدارة المقالات')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'الصفحات' }));
  expect(await screen.findByText('صفحات الموقع')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'الصفحات' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.queryByText('إدارة المقالات')).toBeNull();
});
