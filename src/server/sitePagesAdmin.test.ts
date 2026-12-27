import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { parseSitePage } from '../../scripts/site/pageContent';
import * as blogGitHub from './blogGitHub';
import { applyFields, fieldsOf, getSitePage, listSitePages, pageFile, previewSitePage, problemInArabic, saveSitePage } from './sitePagesAdmin';

// seen-seo-home-landing-pages-task.md, phase 6: the «الصفحات» tab. The pages
// "on the branch" here are the repo's own content/pages files.
const onBranch = (file: string) => readFileSync(`content/pages/${file}`, 'utf8');
const page = (key: Parameters<typeof pageFile>[0]) => parseSitePage(pageFile(key), onBranch(pageFile(key)));
const SLUGS = new Set(['mens-thobe-measurements-guide', 'tracking-tailor-orders-intake-to-delivery', 'thobe-order-form-template', 'مقالة-ثانية']);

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

  // seen-landing-restore-design-task.md, phase 5: the sections the old design
  // brought back are edited in fields; their counts, links and states are not.
  describe("the home page's own sections", () => {
    const home = () => { const current = page('home'); return { current, fields: fieldsOf(current) }; };

    test('they open as fields, grouped as the page shows them, and unchanged they change nothing', () => {
      const { current, fields } = home();
      const h = fields.home!;
      expect(h.slogan).toBe('من الفوضى إلى الوضوح');
      expect([h.facts.length, h.industries.items.length, h.why.items.length, h.security.badges.length, h.pricing.points.length]).toEqual([4, 5, 6, 4, 4]);
      expect(h.points.map((p) => p.length)).toEqual([4, 6, 3]);
      // A point whose title is a link opens as its words; where it leads is shown apart.
      expect(h.points[1][2]).toEqual({ title: 'مراحل الطلب من القص للتسليم', text: 'تعرف وين وقف كل طلب قبل ما يتصل الزبون.', link: '/mens-tailoring-software' });
      expect(h.points[0][0]).toEqual({ title: 'ورقة المقاس تتبدل', text: 'ورقة مقاس تتبدل، والثوب ينقص على مقاس زبون ثاني.' });
      const { page: stored, problems } = applyFields(current, fields, SLUGS);
      expect(problems).toEqual([]);
      expect(stored).toEqual(current);
      expect(fieldsOf(page('mens')).home).toBeUndefined();
    });

    test('an edited text is stored, in the head and in the sections', () => {
      const { current, fields } = home();
      fields.home!.why.items[1].text = 'الطلبات والمبيعات في جوالك.';
      fields.home!.points[1][2].title = 'مراحل الطلب';
      fields.home!.points[2][0].text = 'تجرب سين على شغلك، بدون بطاقة.';
      fields.home!.pricing.points[3] = 'بدون رسوم تأسيس';
      const { page: stored, problems } = applyFields(current, fields, SLUGS);
      expect(problems).toEqual([]);
      expect(stored.home!.why.items[1].text).toBe('الطلبات والمبيعات في جوالك.');
      expect(stored.home!.pricing.points[3]).toBe('بدون رسوم تأسيس');
      // The link stays where it led; only its words changed.
      expect(stored.sections[1].body).toContain('- **[مراحل الطلب](/mens-tailoring-software):** تعرف وين وقف كل طلب قبل ما يتصل الزبون.');
      expect(stored.sections[2].body.split('\n')[0]).toBe('- **تجربة 14 يوم على طلبات محلك:** تجرب سين على شغلك، بدون بطاقة.');
      expect(stored.sections[3]).toEqual(current.sections[3]);
    });

    test('a link, a state and a count are not the screen\'s to change', () => {
      const { current, fields } = home();
      Object.assign(fields.home!.industries.items[3], { status: 'available', link: '/tailoring-software-jeddah' });
      fields.home!.points[1][2].link = 'https://evil.example/';
      fields.home!.points[0][0].link = '/pricing';
      const { page: stored, problems } = applyFields(current, fields, SLUGS);
      expect(problems).toEqual([]);
      expect(stored).toEqual(current);
      for (const change of [
        (h: any) => h.facts.pop(), (h: any) => h.industries.items.push({ name: 'نشاط', text: 'وصف' }), (h: any) => h.why.items.pop(),
        (h: any) => h.security.badges.pop(), (h: any) => h.pricing.points.push('نقطة'), (h: any) => h.points[0].pop(), (h: any) => h.points.pop(),
      ]) {
        const again = home();
        change(again.fields.home);
        const refused = applyFields(again.current, again.fields, SLUGS);
        expect(refused.problems.join(' · ')).toMatch(/ثابت|ناقصة/);
        expect(refused.page).toBe(again.current);
      }
    });

    test.each([
      ['an empty box, by its name on the screen', (h: any) => { h.why.items[2].text = ' '; }, 'خانة «لماذا سين، البطاقة 3: النص» فاضية'],
      ['an empty fact', (h: any) => { h.facts[0].value = ''; }, 'خانة «شريط الحقائق، الخانة 1: الرقم» فاضية'],
      ['a point without its text', (h: any) => { h.points[0][1].text = ''; }, 'القسم 1: فيه نقطة بدون عنوان أو بدون نص (نقاطه 4، وكل نقطة عنوان ونص)'],
      ['a linked point without its words', (h: any) => { h.points[1][5].title = ''; }, 'القسم 2: فيه نقطة بدون عنوان أو بدون نص (نقاطه 6، وكل نقطة عنوان ونص)'],
      ['an old claim in a badge', (h: any) => { h.security.badges[0].text = 'تشفير كامل للبيانات'; }, 'عبارة «تشفير كامل» ممنوعة في صفحات الموقع، غيّر الصياغة'],
      ['«24/7» in a card', (h: any) => { h.why.items[2].text = 'دعم 24/7 على واتساب'; }, 'عبارة «24/7» ممنوعة في صفحات الموقع، غيّر الصياغة'],
      ['«نسخ احتياطي» in a point', (h: any) => { h.points[1][0].text = 'مع نسخ احتياطي يومي.'; }, 'عبارة «نسخ احتياطي» ممنوعة في صفحات الموقع، غيّر الصياغة'],
      ['another price in a fact', (h: any) => { h.facts[1].value = '1,200 ريال'; }, 'السعر المكتوب «1,200 ريال» غير السعر المعتمد (999 ريال)'],
      ['another price in the price card', (h: any) => { h.pricing.badge = 'بـ 850 ريال لأول 10 محلات'; }, 'السعر المكتوب «850 ريال» غير السعر المعتمد (999 ريال)'],
    ])('a save is refused for %s', (_label, change, message) => {
      const { current, fields } = home();
      change(fields.home);
      expect(applyFields(current, fields, SLUGS).problems).toContain(message);
    });

    test('a new line typed in a box does not start a new point or a new section', () => {
      const { current, fields } = home();
      fields.home!.points[0][0].text = 'ورقة مقاس تتبدل.\n- **نقطة خامسة:** نص\n## قسم جديد';
      const { page: stored, problems } = applyFields(current, fields, SLUGS);
      expect(problems).toEqual([]);
      expect(stored.sections).toHaveLength(4);
      expect(stored.sections[0].body.split('\n')).toHaveLength(4);
    });

    test('the preview shows the restored sections with the typed text', async () => {
      const { fields } = home();
      fields.home!.midcta = 'جاهز تشوف محلك؟';
      const res = reply();
      await previewSitePage({ params: { key: 'home' }, body: fields }, res);
      expect(res.body.problems).toEqual([]);
      expect(res.body.html).toContain('<p class="midcta-title">جاهز تشوف محلك؟</p>');
      expect(res.body.html).toContain('id="industries"');
      expect(update).not.toHaveBeenCalled();
    });
  });

  test('a check the screen has no words for is shown as it is', () => {
    expect(problemInArabic('source url must start with https://')).toBe('source url must start with https://');
  });
});

describe('the routes', () => {
  test("the list is the site's pages, no more", async () => {
    const res = reply();
    await listSitePages({}, res);
    expect(res.body.pages.map((p: { key: string }) => p.key)).toEqual(['home', 'mens', 'zatca', 'riyadh', 'jeddah', 'womens', 'readyMade', 'pricing', 'about']);
    expect(res.body.writesAllowed).toBe(true);
  });

  test('a page opens with its fields, what cannot change, and the articles to choose from', async () => {
    const res = reply();
    await getSitePage({ params: { key: 'riyadh' } }, res);
    expect(res.code).toBe(200);
    expect(res.body).toMatchObject({ key: 'riyadh', path: '/tailoring-software-riyadh', kind: 'landing', keyword: page('riyadh').keyword });
    expect(res.body.fields.h1).toBe(page('riyadh').h1);
    expect(res.body.articles).toContain('مقالة-ثانية');
    expect(get).toHaveBeenCalledWith('tailoring-software-riyadh.md', 'content/pages');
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
    expect([file, sha, dir]).toEqual(['mens-tailoring-software.md', 'sha-1', 'content/pages']);
    expect(message).toBe('feat(site): update برنامج محل خياطة رجالي [blog-pending]');
    const stored = parseSitePage(file, content);
    expect(stored.sections[1].body).toBe('نص معدّل من الشاشة.');
    expect(stored.related).toEqual(['مقالة-ثانية']);
    expect(stored.path).toBe('/mens-tailoring-software');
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
    // seen-clothing-direction-task.md, phase 3: the women's page is a landing page; «ابدأ الآن» signs up a women's workshop.
    expect(res.body.html).toContain('login?view=register&amp;vertical=womens_tailoring');
    expect(res.body.problems).toEqual(['عبارة «على مدار الساعة» ممنوعة في صفحات الموقع، غيّر الصياغة']);
    expect(update).not.toHaveBeenCalled();

    const home = reply();
    await previewSitePage({ params: { key: 'home' }, body: fieldsOf(page('home')) }, home);
    expect(home.body.problems).toEqual([]);
    expect(home.body.html).toMatch(/^<!doctype html>/);
    expect(home.body.html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(home.body.html).toContain('class="seen-landing"');
  });

  // seen-blog-github-token-task.md: the code and the Arabic message, never GitHub's English text.
  test('a GitHub failure is a 502 with its code and the Arabic message, never a crash', async () => {
    get.mockRejectedValueOnce(new blogGitHub.BlogGitHubError('Bad credentials', 401, 'auth'));
    const res = reply();
    await getSitePage({ params: { key: 'home' } }, res);
    expect(res.code).toBe(502);
    expect(res.body.code).toBe('BLOG-GH-AUTH');
    expect(res.body.error).toContain('BLOG_GITHUB_TOKEN');
    expect(res.body.error).not.toContain('Bad credentials');
  });
});
