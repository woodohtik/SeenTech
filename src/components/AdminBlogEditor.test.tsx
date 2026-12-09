// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { test, expect, vi, afterEach } from 'vitest';
import AdminBlogEditor from './AdminBlogEditor';

// C1: every admin blog API call must carry the session's bearer token, so
// every test needs a working (mocked) supabase.auth.getSession() -- a
// default resolved session is set right after this mock so every existing
// test keeps working without having to know about auth at all.
const { mockGetSession } = vi.hoisted(() => ({ mockGetSession: vi.fn() }));
vi.mock('../lib/supabase/client', () => ({
  supabase: { auth: { getSession: mockGetSession } },
}));
mockGetSession.mockResolvedValue({ data: { session: { access_token: 'default-test-token' } } });

// No `globals: true` in vitest.config.ts, so @testing-library/react's
// auto-cleanup never registers -- see FractionPicker.test.tsx/VoiceMicButton.test.tsx
// for the same pattern.
afterEach(() => {
  cleanup();
});

// Regression (C1): AdminBlogEditor sent no Authorization header on any API
// call, so every call 401s in real use (the mocked fetch in every other test
// here never caught this). Asserts the header on the simplest call (list).
test('every fetch call includes the Authorization bearer header from the current session', async () => {
  mockGetSession.mockResolvedValueOnce({ data: { session: { access_token: 'test-access-token' } } });
  const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0];
  expect((init as any).headers.Authorization).toBe('Bearer test-access-token');
});

test('renders every article from the API with its computed status', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({ articles: [
      { slug: 'a', title: 'مقالة أولى', cluster: 'orders', publishDate: '2020-01-01T00:00:00Z', status: 'published' },
      // Note: deliberately not literally "مقالة مجدولة" ("scheduled article") --
      // that title would itself contain the word "مجدولة", which the status
      // template below also renders, so `getByText(/مجدولة/)` would match two
      // separate elements (the title cell and the status cell) and throw.
      // Renamed to the same "ordinal" naming scheme as the first article
      // instead, which carries the same test intent without the collision.
      { slug: 'b', title: 'مقالة ثانية', cluster: 'orders', publishDate: '2099-01-01T00:00:00Z', status: 'scheduled' },
    ] }),
  } as any);
  render(<AdminBlogEditor />);
  expect(await screen.findByText('مقالة أولى')).toBeInTheDocument();
  expect(await screen.findByText('مقالة ثانية')).toBeInTheDocument();
  expect(screen.getByText(/منشورة/)).toBeInTheDocument();
  expect(screen.getByText(/مجدولة/)).toBeInTheDocument();
});

test('filling the form and clicking preview calls the preview endpoint and shows the returned html', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any) // initial list load
    .mockResolvedValueOnce({ ok: true, json: async () => ({ html: '<html><body>معاينة</body></html>' }) } as any); // preview
  render(<AdminBlogEditor />);
  await screen.findByRole('button', { name: /مقالة جديدة/ });
  fireEvent.click(screen.getByRole('button', { name: /مقالة جديدة/ }));
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'عنوان تجريبي' } });
  fireEvent.click(screen.getByRole('button', { name: /معاينة/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/preview', expect.objectContaining({ method: 'POST' })));
});

test('saving a new article POSTs to the articles endpoint and refreshes the list', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ slug: 'new-article' }) } as any)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [{ slug: 'new-article', title: 'عنوان جديد', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', status: 'published' }] }) } as any);
  render(<AdminBlogEditor />);
  await screen.findByRole('button', { name: /مقالة جديدة/ });
  fireEvent.click(screen.getByRole('button', { name: /مقالة جديدة/ }));
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'عنوان جديد' } });
  fireEvent.click(screen.getByRole('button', { name: /^حفظ/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/articles', expect.objectContaining({ method: 'POST' })));
  expect(await screen.findByText('عنوان جديد')).toBeInTheDocument();
});

test('clicking delete asks for confirmation before calling the delete endpoint', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [
    { slug: 'a', title: 'مقالة', cluster: 'orders', publishDate: '2020-01-01T00:00:00Z', status: 'published' },
  ] }) } as any);
  render(<AdminBlogEditor />);
  await screen.findByText('مقالة');
  fireEvent.click(screen.getByRole('button', { name: /حذف/ }));
  expect(screen.getByText(/تأكيد الحذف/)).toBeInTheDocument();
});

test('a failed save (409 slug collision) keeps the admin on the form, shows an Arabic message naming the existing title, and does not refresh the list', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any) // initial list load
    .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: 'an article with this slug already exists', existingTitle: 'عنوان آخر' }) } as any); // rejected save
  render(<AdminBlogEditor />);
  await screen.findByRole('button', { name: /مقالة جديدة/ });
  fireEvent.click(screen.getByRole('button', { name: /مقالة جديدة/ }));
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'عنوان مكرر' } });
  fireEvent.click(screen.getByRole('button', { name: /^حفظ/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/articles', expect.objectContaining({ method: 'POST' })));
  // I7: a dedicated Arabic message naming the existing article's title --
  // not the raw server error text.
  expect(await screen.findByText(/الاسم مستخدم من قبل: عنوان آخر/)).toBeInTheDocument();
  // Stayed on the form -- a failed save never silently looks like a success.
  expect(screen.getByLabelText(/العنوان/)).toHaveValue('عنوان مكرر');
  // No third call refreshing the list after the rejected save.
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

// I7: the save confirmation must distinguish an immediate publish from a
// scheduled one, per the spec's Arabic copy.
test('saving with a future publish date shows a "مجدولة لـ" confirmation, not the generic success message', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any) // initial list load
    .mockResolvedValueOnce({ ok: true, json: async () => ({ slug: 'future-article' }) } as any) // save
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any); // refreshed list
  render(<AdminBlogEditor />);
  await screen.findByRole('button', { name: /مقالة جديدة/ });
  fireEvent.click(screen.getByRole('button', { name: /مقالة جديدة/ }));
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'عنوان مستقبلي' } });
  const futureLocal = (() => {
    const d = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  })();
  fireEvent.change(screen.getByLabelText(/تاريخ النشر/), { target: { value: futureLocal } });
  fireEvent.click(screen.getByRole('button', { name: /^حفظ/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/articles', expect.objectContaining({ method: 'POST' })));
  expect(await screen.findByText(/مجدولة لـ/)).toBeInTheDocument();
});

// seen-vercel-usage-round2-task.md, phase 3: a save no longer builds the site
// at once -- it goes up with the next sweep (15 minutes), or «انشر الآن».
test('saving with a past/now publish date says it goes up within 15 minutes, or «انشر الآن»', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any) // initial list load
    .mockResolvedValueOnce({ ok: true, json: async () => ({ slug: 'past-article' }) } as any) // save
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any); // refreshed list
  render(<AdminBlogEditor />);
  await screen.findByRole('button', { name: /مقالة جديدة/ });
  fireEvent.click(screen.getByRole('button', { name: /مقالة جديدة/ }));
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'عنوان سابق' } });
  fireEvent.change(screen.getByLabelText(/تاريخ النشر/), { target: { value: '2020-01-01T00:00' } });
  fireEvent.click(screen.getByRole('button', { name: /^حفظ/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/articles', expect.objectContaining({ method: 'POST' })));
  expect(await screen.findByText('حُفظ. ينزل خلال 15 دقيقة، أو اضغط «انشر الآن»')).toBeInTheDocument();
});

test('«انشر الآن» asks the server to build the blog now', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any) // initial list load
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, rebuilt: true }) } as any); // publish now
  render(<AdminBlogEditor />);
  fireEvent.click(await screen.findByRole('button', { name: /انشر الآن/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/publish-now', expect.objectContaining({ method: 'POST' })));
  expect(await screen.findByText(/بدأ النشر/)).toBeInTheDocument();
});

test('a failed fetch (404) when opening the edit form does not open a blank form', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [
      { slug: 'a', title: 'مقالة', cluster: 'orders', publishDate: '2020-01-01T00:00:00Z', status: 'published' },
    ] }) } as any) // initial list load
    .mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ error: 'not found' }) } as any); // edit fetch
  render(<AdminBlogEditor />);
  await screen.findByText('مقالة');
  fireEvent.click(screen.getByRole('button', { name: /تعديل/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/articles/a', expect.objectContaining({ headers: expect.any(Object) })));
  expect(await screen.findByText(/not found/)).toBeInTheDocument();
  // Stayed on the list -- no blank form opened on the failed fetch.
  expect(screen.queryByLabelText(/العنوان/)).not.toBeInTheDocument();
});

test('clicking edit populates the form with the fetched article (title, meta, category, publish date, related, body)', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [
      { slug: 'a', title: 'عنوان قديم', cluster: 'orders', publishDate: '2020-06-15T08:30:00Z', status: 'published' },
      { slug: 'b', title: 'مقالة أخرى', cluster: 'orders', publishDate: '2020-01-01T00:00:00Z', status: 'published' },
    ] }) } as any) // initial list load
    .mockResolvedValueOnce({ ok: true, json: async () => ({
      title: 'عنوان قديم',
      metaDescription: 'وصف قديم',
      cluster: 'orders',
      publishDate: '2020-06-15T08:30:00Z',
      related: ['b'],
      body: 'نص المقالة القديم',
    }) } as any); // edit fetch for slug 'a'
  render(<AdminBlogEditor />);
  await screen.findByText('عنوان قديم');
  fireEvent.click(screen.getAllByRole('button', { name: /تعديل/ })[0]);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/articles/a', expect.objectContaining({ headers: expect.any(Object) })));

  expect(await screen.findByLabelText(/العنوان/)).toHaveValue('عنوان قديم');
  expect(screen.getByLabelText(/الوصف التعريفي/)).toHaveValue('وصف قديم');
  expect(screen.getByLabelText(/التصنيف/)).toHaveValue('orders');
  expect(screen.getByLabelText(/المحتوى/)).toHaveValue('نص المقالة القديم');

  // The datetime-local field's value is derived from the ISO publishDate via
  // the same local-time field math the implementation uses (asserted this
  // way, rather than a hardcoded string, so the test doesn't depend on the
  // host machine's timezone).
  const expectedLocalValue = (() => {
    const d = new Date('2020-06-15T08:30:00Z');
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  })();
  expect(screen.getByLabelText(/تاريخ النشر/)).toHaveValue(expectedLocalValue);

  // The related multi-select is pre-selected with the fetched article's own slug.
  const relatedSelect = screen.getByLabelText(/مقالات ذات صلة/) as HTMLSelectElement;
  const selectedRelated = Array.from(relatedSelect.selectedOptions).map(o => o.value);
  expect(selectedRelated).toEqual(['b']);
});

// Review Focus: deleting an article doesn't update other articles' own `related`
// arrays (the public build already tolerates the resulting dangling slug by
// skipping it with a console warning -- pre-existing behavior, not new scope
// here), so the author should be told this up front rather than discovering a
// related-card silently vanished elsewhere later.
test('the delete confirmation names the article and warns that other articles may reference it', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [
    { slug: 'a', title: 'مقالة', cluster: 'orders', publishDate: '2020-01-01T00:00:00Z', status: 'published' },
  ] }) } as any);
  render(<AdminBlogEditor />);
  await screen.findByText('مقالة');
  fireEvent.click(screen.getByRole('button', { name: /حذف/ }));
  expect(screen.getByText(/مقالة/)).toBeInTheDocument(); // the confirmation names it
  expect(screen.getByText(/قد تشير إليها مقالات أخرى/)).toBeInTheDocument();
});

// seen-aeo-ai-search-task.md, phase 3: the two optional fields of an
// article's head are in the editor, so saving from here does not drop them.
test('editing shows "answer" and "updated date", counts the answer\'s words, and saving sends both', async () => {
  const answer = Array.from({ length: 41 }, (_, i) => `كلمة${i}`).join(' ');
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [{ slug: 'a', title: 'عنوان قديم', cluster: 'orders', publishDate: '2020-06-15T08:30:00Z', status: 'published' }] }) } as any)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ title: 'عنوان قديم', metaDescription: 'وصف', cluster: 'orders', publishDate: '2020-06-15T08:30:00Z', related: [], body: 'نص', answer, updatedDate: '2026-12-01' }) } as any)
    .mockResolvedValue({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor />);
  await screen.findByText('عنوان قديم');
  fireEvent.click(screen.getAllByRole('button', { name: /تعديل/ })[0]);
  const field = await screen.findByLabelText(/الجواب المباشر/);
  expect(field).toHaveValue(answer);
  expect(screen.getByLabelText(/تاريخ آخر تحديث/)).toHaveValue('2026-12-01');
  expect(screen.getByText(/41 كلمة/)).toBeInTheDocument();

  fireEvent.change(field, { target: { value: 'قصير جدا' } });
  expect(screen.getByText(/2 كلمة/)).toHaveClass('text-danger');
  fireEvent.change(field, { target: { value: '' } });
  fireEvent.change(screen.getByLabelText(/تاريخ آخر تحديث/), { target: { value: '2026-12-05' } });
  fireEvent.click(screen.getByRole('button', { name: /^حفظ/ }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/admin/blog/articles/a' && (init as any)?.method === 'PUT')).toBe(true));
  const put = fetchMock.mock.calls.find(([url, init]) => url === '/api/admin/blog/articles/a' && (init as any)?.method === 'PUT')!;
  expect(JSON.parse((put[1] as any).body)).toMatchObject({ answer: '', updatedDate: '2026-12-05' });
});

test('a new article opens with both fields empty', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor />);
  fireEvent.click(await screen.findByRole('button', { name: /مقالة جديدة/ }));
  expect(screen.getByLabelText(/الجواب المباشر/)).toHaveValue('');
  expect(screen.getByLabelText(/تاريخ آخر تحديث/)).toHaveValue('');
});

// seen-english-urls-task.md, decision 4: a new article's address is English -- suggested from the
// title by its meaning, and the writer's to change before the first save.
test('a new article: the address follows the title until the writer types their own, and is sent with the save', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ slug: 'mens-thobe-measurements-guide' }) } as any)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor />);
  fireEvent.click(await screen.findByRole('button', { name: /مقالة جديدة/ }));
  const slug = screen.getByLabelText('الرابط (بالإنجليزي)');
  expect(slug).toHaveValue('');
  expect(slug).toBeEnabled();
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'مقاسات الثوب' } });
  expect(slug).toHaveValue('measurements-thobe');
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'مقاسات الثوب الرجالي' } });
  expect(slug).toHaveValue('measurements-thobe-mens');

  // The writer's own: small letters, a dash where a space was typed. The title no longer moves it.
  fireEvent.change(slug, { target: { value: 'Mens Thobe measurements-guide' } });
  expect(slug).toHaveValue('mens-thobe-measurements-guide');
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'مقاسات الثوب الرجالي: دليل صاحب المحل' } });
  expect(slug).toHaveValue('mens-thobe-measurements-guide');
  expect(slug).toHaveAttribute('aria-invalid', 'false');
  expect(screen.getByText('seentech.io/blog/mens-thobe-measurements-guide')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /^حفظ/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/articles', expect.objectContaining({ method: 'POST' })));
  expect(JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string).slug).toBe('mens-thobe-measurements-guide');
});

test('an address with Arabic letters in it is marked, with what it should be', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor />);
  fireEvent.click(await screen.findByRole('button', { name: /مقالة جديدة/ }));
  const slug = screen.getByLabelText('الرابط (بالإنجليزي)');
  fireEvent.change(slug, { target: { value: 'مقاسات-الثوب' } });
  expect(slug).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('حروف إنجليزية صغيرة وأرقام وشرطة بس، بدون مسافات.')).toBeInTheDocument();
  expect(screen.queryByText(/seentech\.io\/blog\//)).not.toBeInTheDocument();
});

test('an article that is saved already shows its address and does not let it change', async () => {
  vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => ({ articles: [{ slug: 'how-to-measure-a-thobe', title: 'طريقة أخذ مقاسات الثوب', cluster: 'measurements', publishDate: '2020-06-15T08:30:00Z', status: 'published' }] }) } as any)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ title: 'طريقة أخذ مقاسات الثوب', metaDescription: 'وصف', cluster: 'measurements', publishDate: '2020-06-15T08:30:00Z', related: [], body: 'نص' }) } as any);
  render(<AdminBlogEditor />);
  await screen.findByText('طريقة أخذ مقاسات الثوب');
  fireEvent.click(screen.getAllByRole('button', { name: /تعديل/ })[0]);
  const slug = await screen.findByLabelText('الرابط (بالإنجليزي)');
  expect(slug).toHaveValue('how-to-measure-a-thobe');
  expect(slug).toBeDisabled();
  expect(screen.getByText('رابط المقالة ما يتغيّر بعد حفظها.')).toBeInTheDocument();
  // Changing the title of a saved article does not touch its address.
  fireEvent.change(screen.getByLabelText(/العنوان/), { target: { value: 'عنوان ثاني للثوب' } });
  expect(slug).toHaveValue('how-to-measure-a-thobe');
});

// seen-blog-github-token-task.md, phase 1 items 4 and 5: when GitHub refuses, the screen says why and
// how to fix it, never «لا توجد مقالات بعد»; with a refused key nothing can be started that would fail.
const refusedList = (code: string, error: string) => vi.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 502, json: async () => ({ error, code }) } as any);

test('a refused key: the reason and the fix in Arabic, with its code; no "no articles yet"; new article and publish now are off', async () => {
  refusedList('BLOG-GH-AUTH', 'ربط المدونة مع GitHub متوقف: مفتاح الوصول انتهى أو انسحب. حدّث BLOG_GITHUB_TOKEN في Vercel ثم أعد النشر.');
  render(<AdminBlogEditor />);
  const card = await screen.findByTestId('blog-github-problem');
  expect(card).toHaveTextContent('مفتاح الوصول انتهى أو انسحب');
  expect(card).toHaveTextContent('BLOG-GH-AUTH');
  expect(screen.queryByText('لا توجد مقالات بعد')).not.toBeInTheDocument();
  expect(screen.queryByText('أنشئ أول مقالة')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /مقالة جديدة/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'انشر الآن' })).toBeDisabled();
});

test('a short wait from GitHub: its message, and the buttons stay on', async () => {
  refusedList('BLOG-GH-RATE', 'GitHub طلب نوقف شوي. جرّب بعد دقايق.');
  render(<AdminBlogEditor />);
  expect(await screen.findByTestId('blog-github-problem')).toHaveTextContent('GitHub طلب نوقف شوي');
  expect(screen.getByRole('button', { name: /مقالة جديدة/ })).toBeEnabled();
});

test('the key refused as the screen opens (from the status) turns the buttons off too', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor githubCode="BLOG-GH-AUTH" />);
  expect(await screen.findByTestId('blog-github-problem')).toHaveTextContent('BLOG_GITHUB_TOKEN');
  expect(screen.getByRole('button', { name: /مقالة جديدة/ })).toBeDisabled();
});

test('an empty list that did load says "no articles yet", and no problem card', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor />);
  expect(await screen.findByText('لا توجد مقالات بعد')).toBeInTheDocument();
  expect(screen.queryByTestId('blog-github-problem')).not.toBeInTheDocument();
});

test('the last successful publish is under «انشر الآن»', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ articles: [] }) } as any);
  render(<AdminBlogEditor lastPublishAt="2026-12-09T04:20:00.000Z" />);
  expect(await screen.findByText(/آخر نشر ناجح:/)).toBeInTheDocument();
});
