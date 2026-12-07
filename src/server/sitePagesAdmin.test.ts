import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { parseSitePage } from '../../scripts/site/pageContent';
import * as blogGitHub from './blogGitHub';
import { applyFields, fieldsOf, getSitePage, listSitePages, pageFile, previewSitePage, problemInArabic, saveSitePage } from './sitePagesAdmin';

// seen-seo-home-landing-pages-task.md, phase 6: the «الصفحات» tab. The pages
// "on the branch" here are the repo's own content/pages files.
const onBranch = (file: string) => readFileSync(`content/pages/${file}`, 'utf8');
const page = (key: Parameters<typeof pageFile>[0]) => parseSitePage(pageFile(key), onBranch(pageFile(key)));
const SLUGS = new Set(['مقاسات-الثوب-الرجالي-دليل-صاحب-المحل', 'كيف-تتابع-طلبات-الخياط-من-الاستلام-للتسليم', 'ورقة-طلب-الثوب-الخانات-اللي-لازم-تكون-فيها-نموذج', 'مقالة-ثانية']);

const reply = () => {
  const res = { code: 0, body: undefined as any, status(c: number) { res.code = c; return res; }, json(b: unknown) { res.body = b; return res; } };
  return res;
};

let get: ReturnType<typeof vi.spyOn>;
let update: ReturnType<typeof vi.spyOn>;
const env = process.env.VERCEL_ENV;
beforeEach(() => {
  delete process.env.VERCEL_ENV;
  get = vi.spyOn(blogGitHub, 'getBlogFile').mockImplementation(async (name: string, dir?: string) => {
    if (dir !== 'content/pages') throw new blogGitHub.BlogGitHubError(`${name} not found`, 404);
    return { path: `content/pages/${name}`, sha: 'sha-1', content: onBranch(name) };
  });
  update = vi.spyOn(blogGitHub, 'updateBlogFile').mockResolvedValue(undefined);
  vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([...SLUGS].map((s) => ({ name: `${s}.md`, sha: 'x' })));
});
afterEach(() => {
  vi.restoreAllMocks();
  if (env === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = env;
});

describe("applyFields: the fields go into the page, and the build's checks decide", () => {
  test('an edited section is stored; the address, kind and keyword cannot be changed from here', () => {
    const current = page('mens');
    const fields = fieldsOf(current);
    fields.sections[0].body = 'نص جديد للقسم الأول.';
    const { page: stored, problems } = applyFields(current, { ...fields, path: '/رابط-ثاني', kind: 'home', keyword: 'كلمة ثانية', price: 1 }, SLUGS);
    expect(problems).toEqual([]);
    expect(stored.sections[0].body).toBe('نص جديد للقسم الأول.');
    expect(stored).toMatchObject({ path: current.path, kind: current.kind, keyword: current.keyword, price: current.price, cta: current.cta });
  });

  test('unchanged fields change nothing in the page', () => {
    for (const key of ['home', 'mens', 'zatca', 'womens'] as const) {
      const current = page(key);
      const slugs = new Set([...SLUGS, ...current.related]);
      expect(applyFields(current, fieldsOf(current), slugs)).toEqual({ page: current, problems: [] });
    }
  });

  test('«معتمد من زاتكا» is refused, in words the writer reads', () => {
    const current = page('zatca');
    const fields = fieldsOf(current);
    fields.faq[0].a = 'نعم، سين معتمد من زاتكا.';
    const { problems } = applyFields(current, fields, new Set(current.related));
    expect(problems).toEqual(['عبارة «معتمد من زاتكا» ممنوعة في صفحات الموقع، غيّر الصياغة']);
  });

  test('a price that is not the approved one is refused', () => {
    const current = page('home');
    const fields = fieldsOf(current);
    fields.sections[3].body = 'السعر 1,200 ريال بالسنة.';
    expect(applyFields(current, fields, SLUGS).problems).toEqual(['السعر المكتوب «1,200 ريال» غير السعر المعتمد (999 ريال)']);
  });

  test('a second H1, a new «## » section, and a changed number of sections or questions are refused', () => {
    const current = page('mens');
    const slugs = new Set(current.related);
    const h1 = fieldsOf(current); h1.sections[0].body = '# عنوان ثاني\n\nنص';
    expect(applyFields(current, h1, slugs).problems[0]).toMatch(/H1 واحد فقط/);
    const h2 = fieldsOf(current); h2.sections[0].body = 'نص\n\n## قسم مدسوس\n\nنص ثاني';
    expect(applyFields(current, h2, slugs).problems[0]).toMatch(/عدد الأقسام ثابت/);
    const fewer = fieldsOf(current); fewer.sections.pop();
    expect(applyFields(current, fewer, slugs).problems).toEqual([`عدد الأقسام ثابت (${current.sections.length})، ما ينضاف قسم ولا ينحذف من هنا`]);
    const more = fieldsOf(current); more.faq.push({ q: 'سؤال؟', a: 'جواب' });
    expect(applyFields(current, more, slugs).problems[0]).toMatch(/عدد الأسئلة ثابت/);
  });

  test('an empty title or intro, a question without its answer, and an article that is not there are each named', () => {
    const current = page('mens');
    const fields = fieldsOf(current);
    fields.title = '  ';
    fields.intro = '';
    fields.faq[1].a = '';
    fields.related = ['مقالة-ما-لها-وجود'];
    expect(applyFields(current, fields, SLUGS).problems).toEqual([
      'المقدمة فاضية', 'خانة العنوان فاضية', 'فيه سؤال بدون نص أو بدون جواب', 'المقالة القريبة «مقالة-ما-لها-وجود» ما لها مقالة في المدونة',
    ]);
    const twice = fieldsOf(current);
    twice.related = ['مقالة-ثانية', 'مقالة-ثانية'];
    expect(applyFields(current, twice, SLUGS).problems).toEqual(['نفس المقالة مختارة مرتين في المقالات القريبة']);
  });

  test("the home page's opening line is kept where it lives (subtitle)", () => {
    const current = page('home');
    const fields = fieldsOf(current);
    expect(fields.intro).toBe(current.subtitle);
    fields.intro = 'سطر افتتاح جديد.';
    const { page: stored, problems } = applyFields(current, fields, SLUGS);
    expect(problems).toEqual([]);
    expect(stored.subtitle).toBe('سطر افتتاح جديد.');
    expect(stored.intro).toBeUndefined();
  });

  test('a check the screen has no words for is shown as it is', () => {
    expect(problemInArabic('source url must start with https://')).toBe('source url must start with https://');
  });
});

describe('the routes', () => {
  test("the list is the site's pages, no more", async () => {
    const res = reply();
    await listSitePages({}, res);
    expect(res.body.pages.map((p: { key: string }) => p.key)).toEqual(['home', 'mens', 'zatca', 'riyadh', 'jeddah', 'womens', 'curtains', 'pricing', 'about']);
    expect(res.body.writesAllowed).toBe(true);
  });

  test('a page opens with its fields, what cannot change, and the articles to choose from', async () => {
    const res = reply();
    await getSitePage({ params: { key: 'riyadh' } }, res);
    expect(res.code).toBe(200);
    expect(res.body).toMatchObject({ key: 'riyadh', path: '/برنامج-خياط-الرياض', kind: 'landing', keyword: page('riyadh').keyword });
    expect(res.body.fields.h1).toBe(page('riyadh').h1);
    expect(res.body.articles).toContain('مقالة-ثانية');
    expect(get).toHaveBeenCalledWith('برنامج-خياط-الرياض.md', 'content/pages');
  });

  test('a name that is not one of the seven is 404, and nothing is read', async () => {
    for (const key of ['nope', '__proto__', 'constructor', '../blog/x']) {
      const res = reply();
      await saveSitePage({ params: { key }, body: {} }, res);
      expect(res.code).toBe(404);
    }
    expect(get).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  test('a save commits the page to content/pages, tagged to wait for the one build', async () => {
    const fields = fieldsOf(page('mens'));
    fields.related = ['مقالة-ثانية'];
    fields.sections[1].body = 'نص معدّل من الشاشة.';
    const res = reply();
    await saveSitePage({ params: { key: 'mens' }, body: fields }, res);
    expect(res.code).toBe(200);
    expect(update).toHaveBeenCalledTimes(1);
    const [file, content, sha, message, dir] = update.mock.calls[0] as string[];
    expect([file, sha, dir]).toEqual(['برنامج-محل-خياطة-رجالي.md', 'sha-1', 'content/pages']);
    expect(message).toBe('feat(site): update برنامج محل خياطة رجالي [blog-pending]');
    const stored = parseSitePage(file, content);
    expect(stored.sections[1].body).toBe('نص معدّل من الشاشة.');
    expect(stored.related).toEqual(['مقالة-ثانية']);
    expect(stored.path).toBe('/برنامج-محل-خياطة-رجالي');
  });

  test('a save with «معتمد من زاتكا» is refused with the reason, and nothing is written', async () => {
    const fields = fieldsOf(page('mens'));
    fields.related = [];
    fields.intro = 'برنامج معتمد من زاتكا لمحلك.';
    const res = reply();
    await saveSitePage({ params: { key: 'mens' }, body: fields }, res);
    expect(res.code).toBe(400);
    expect(res.body.error).toBe('عبارة «معتمد من زاتكا» ممنوعة في صفحات الموقع، غيّر الصياغة');
    expect(update).not.toHaveBeenCalled();
  });

  test('on staging (a preview) nothing is saved: the main site only, like the blog', async () => {
    process.env.VERCEL_ENV = 'preview';
    const res = reply();
    await saveSitePage({ params: { key: 'mens' }, body: fieldsOf(page('mens')) }, res);
    expect(res.code).toBe(403);
    expect(res.body.code).toBe('blog_production_only');
    expect(get).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  test('the preview is the page as the site builds it, with what a save would refuse, and writes nothing', async () => {
    const fields = fieldsOf(page('womens'));
    fields.related = [];
    fields.h1 = 'عنوان من المعاينة';
    fields.faq[0].a = 'على مدار الساعة.';
    const res = reply();
    await previewSitePage({ params: { key: 'womens' }, body: fields }, res);
    expect(res.code).toBe(200);
    expect(res.body.html).toContain('<h1>عنوان من المعاينة</h1>');
    expect(res.body.html).toContain('data-lead-kind="waitlist_womens"');
    expect(res.body.problems).toEqual(['عبارة «على مدار الساعة» ممنوعة في صفحات الموقع، غيّر الصياغة']);
    expect(update).not.toHaveBeenCalled();

    const home = reply();
    await previewSitePage({ params: { key: 'home' }, body: fieldsOf(page('home')) }, home);
    expect(home.body.problems).toEqual([]);
    expect(home.body.html).toMatch(/^<!doctype html>/);
    expect(home.body.html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(home.body.html).toContain('class="seen-landing"');
  });

  test('a GitHub failure is a 502 with its message, never a crash', async () => {
    get.mockRejectedValueOnce(new blogGitHub.BlogGitHubError('Bad credentials', 401));
    const res = reply();
    await getSitePage({ params: { key: 'home' } }, res);
    expect(res.code).toBe(502);
    expect(res.body.error).toBe('Bad credentials');
  });
});
