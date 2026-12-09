import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { checkSitePage, loadSitePages, parseSitePage, serializeSitePage } from './pageContent';
import { SITE_PAGES } from './clusterLinks';

// seen-seo-home-landing-pages-task.md, phase 1: the seven pages are content
// files, and the build refuses a page that breaks one of the rules.
const RAW = `---
path: "/tailoring-software-riyadh"
kind: landing
keyword: برنامج خياط الرياض
title: "برنامج لمحلات الخياطة في الرياض | سين"
description: وصف الصفحة
h1: برنامج لمحلات الخياطة في الرياض
intro: مقدمة الصفحة.
cta: ابدأ الآن
price: 999
faq:
  - q: سؤال؟
    a: جواب.
related:
  - مقالة-موجودة
---
## القسم الأول

نص القسم، والسعر 999 ريال بالسنة.

## القسم الثاني

- بند
`;
const ARTICLES = new Set(['مقالة-موجودة']);
const page = () => parseSitePage('tailoring-software-riyadh.md', RAW);

describe('site page content', () => {
  it('reads the head and splits the body into its H2 sections', () => {
    const p = page();
    expect(p).toMatchObject({ path: '/tailoring-software-riyadh', kind: 'landing', h1: 'برنامج لمحلات الخياطة في الرياض', price: 999, related: ['مقالة-موجودة'] });
    expect(p.sections).toEqual([
      { heading: 'القسم الأول', body: 'نص القسم، والسعر 999 ريال بالسنة.' },
      { heading: 'القسم الثاني', body: '- بند' },
    ]);
    expect(checkSitePage(p, ARTICLES)).toEqual([]);
  });

  it('written back and read again, it is the same page', () => {
    const p = page();
    expect(parseSitePage(p.file, serializeSitePage(p))).toEqual(p);
  });

  it.each([
    ['no title', (p: any) => { p.title = ' '; }, /title/],
    ['no description', (p: any) => { p.description = ''; }, /description/],
    ['a second H1 in the text', (p: any) => { p.sections[0].body = '# عنوان ثاني'; }, /H1/],
    ['«معتمد من زاتكا»', (p: any) => { p.faq[0].a = 'سين معتمد من زاتكا.'; }, /معتمد من زاتكا/],
    ['«على مدار الساعة»', (p: any) => { p.intro = 'دعم على مدار الساعة'; }, /على مدار الساعة/],
    ['a related article with no file', (p: any) => { p.related = ['ما-لها-مقالة']; }, /ما-لها-مقالة/],
    ['a price other than the approved one', (p: any) => { p.sections[0].body = 'السعر 1,000 ريال بالسنة'; }, /1,000/],
    ['a price field other than the approved one', (p: any) => { p.price = 850; }, /850/],
    ['a path that is not one of the seven', (p: any) => { p.path = '/صفحة-جديدة'; }, /path/],
  ])('refuses %s', (_label, change, message) => {
    const p = page();
    change(p);
    expect(checkSitePage(p, ARTICLES).join('\n')).toMatch(message);
  });

  it('the ZATCA threshold is not taken for a price', () => {
    const p = page();
    p.intro = 'تجاوزت إيراداتها 187,500 ريال';
    expect(checkSitePage(p, ARTICLES)).toEqual([]);
  });

  it("a waiting page's kinds of work are the server's closed list", () => {
    const p = page();
    Object.assign(p, { path: '/womens-tailoring-software', file: 'womens-tailoring-software.md', kind: 'waitlist' });
    expect(checkSitePage(p, ARTICLES).join('\n')).toMatch(/form/);
    p.form = { kind: 'waitlist_womens', heading: 'سجل اهتمامك', success: 'تم', consent: 'موافقة', interests: { abayas: 'عبايات', cars: 'سيارات' } };
    expect(checkSitePage(p, ARTICLES).join('\n')).toMatch(/interests/);
  });
});

describe('content/pages', () => {
  const pages = loadSitePages('content/pages', 'content/blog');

  it('holds a file for every page of the site, each passing the build checks', () => {
    expect(pages.map((p) => p.path).sort()).toEqual(Object.values(SITE_PAGES).map((p) => p.path).sort());
    expect(readdirSync('content/pages').filter((f) => f.endsWith('.md'))).toHaveLength(Object.keys(SITE_PAGES).length);
  });

  it('the home page has its four sections and six questions (the SEO five, then one more); «الأسعار» four (seen-aeo-ai-search-task.md), and so the four pages of the searched question (seen-geo-visibility-task.md); the others three', () => {
    const four = (['pricing', 'mens', 'womens', 'riyadh', 'jeddah'] as const).map((k) => SITE_PAGES[k].path as string);
    for (const p of pages) expect(p.faq, p.path).toHaveLength(p.kind === 'home' ? 6 : four.includes(p.path) ? 4 : 3);
    expect(pages.find((p) => p.kind === 'home')!.sections).toHaveLength(4);
  });

  it('only the home page has the home fields', () => {
    for (const p of pages) expect(!!p.home, p.path).toBe(p.kind === 'home');
  });

  it('every page links three related articles, except the home page', () => {
    for (const p of pages) expect(p.related, p.path).toHaveLength(p.kind === 'home' ? 0 : 3);
  });
});
