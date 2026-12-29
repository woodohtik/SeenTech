import { describe, expect, it } from 'vitest';
import { renderSitePages } from './buildPages';
import { SITE_PAGES } from './clusterLinks';

// seen-seo-home-landing-pages-task.md, phase 2: the six pages are built as
// static HTML from content/pages, with the blog's header, footer and CSS.
const NOW = new Date('2026-12-07T09:00:00Z');
const built = await renderSitePages('content/pages', 'content/blog', NOW);
const html = (key: keyof typeof SITE_PAGES) => built.pages.find((p) => p.key === key)!.html;
const jsonLd = (doc: string) => [...doc.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

describe('the six static pages', () => {
  it('one file for each page but the home page, at its Arabic address', () => {
    expect(built.pages.map((p) => p.outPath).sort()).toEqual(
      Object.values(SITE_PAGES).filter((p) => p.kind !== 'home').map((p) => `${p.path.slice(1)}/index.html`).sort(),
    );
  });

  it.each(built.pages.map((p) => [p.key, p.html] as const))('%s: one H1, title, description, canonical, Open Graph', (key, doc) => {
    const page = SITE_PAGES[key];
    expect(doc.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(doc).toMatch(/<title>[^<]+ \| سين<\/title>/);
    expect(doc).toMatch(/<meta name="description" content="[^"]{40,}">/);
    expect(doc).toContain(`<link rel="canonical" href="https://www.seentech.io${page.path}">`);
    expect(doc).toContain(`<meta property="og:image" content="https://www.seentech.io/site-og/${key}.png">`);
    expect(doc).not.toMatch(/معتمد من زاتكا|على مدار الساعة|نسخ احتياطي تلقائي/);
    expect(doc).not.toMatch(/✏️|➕/);
  });

  it.each(built.pages.map((p) => [p.key, p.html] as const))('%s: BreadcrumbList and FAQPage, the questions as they are shown', (key, doc) => {
    const data = jsonLd(doc);
    // «الأسعار» and «عن سين» add one more after these two (aeoPages.test.ts).
    expect(data.map((d) => d['@type']).slice(0, 2)).toEqual(['BreadcrumbList', 'FAQPage']);
    expect(data).toHaveLength(key === 'pricing' || key === 'about' ? 3 : 2);
    const faq = data[1].mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;
    // The four pages that answer the searched question carry it as a fourth (seen-geo-visibility-task.md, geoContent.test.ts).
    expect(faq).toHaveLength(['pricing', 'mens', 'womens', 'riyadh', 'jeddah'].includes(key) ? 4 : 3);
    for (const q of faq) {
      expect(doc).toContain(`<summary>${q.name}</summary>`);
      expect(doc.replace(/<[^>]+>/g, '')).toContain(q.acceptedAnswer.text);
    }
  });

  it('a landing page: «ابدأ الآن» opens the sign-up screen; its related articles are linked', () => {
    const doc = html('mens');
    expect(doc).toMatch(/<a class="btn btn-cta" href="https:\/\/www\.seentech\.io\/login\?view=register" data-track="cta_page">ابدأ الآن<\/a>/);
    expect(doc.match(/class="card-link"/g)).toHaveLength(3);
    expect(doc).toContain('href="https://www.seentech.io/blog/mens-thobe-measurements-guide"');
    expect(doc).toContain('<a href="/zatca-e-invoicing">فاتورة زاتكا لمحل الخياطة</a>');
    expect(doc).not.toContain('data-lead-kind');
  });

  it('the ZATCA page shows its source, and names the date the task decided', () => {
    const doc = html('zatca');
    expect(doc).toContain('href="https://zatca.gov.sa/ar/MediaCenter/News/Pages/Wave25-E-invoicing.aspx"');
    expect(doc).toContain('ويبدأ الربط من 1 فبراير 2027');
  });

  it('an article not published yet is not linked (the ZATCA articles are scheduled)', () => {
    expect(html('zatca')).not.toContain('class="card-link"');
    const later = renderSitePages('content/pages', 'content/blog', new Date('2027-02-01T00:00:00Z'));
    return later.then((b) => expect(b.pages.find((p) => p.key === 'zatca')!.html.match(/class="card-link"/g)).toHaveLength(3));
  });

  // seen-clothing-direction-task.md, phase 3: women's tailoring is open, so its page is a landing page -- «ابدأ الآن»
  // opens the sign-up screen with women's tailoring chosen; no waiting list, no «limited number».
  it('the women\'s page is a landing page: «ابدأ الآن» signs up a women\'s workshop', () => {
    const doc = html('womens');
    const signup = 'https://www.seentech.io/login?view=register&amp;vertical=womens_tailoring';
    expect(doc).toContain(`<a class="btn btn-cta" href="${signup}" data-track="cta_page">ابدأ الآن</a>`);
    expect(doc).toContain(`<a class="btn btn-cta" href="${signup}" data-track="cta_page_end">ابدأ الآن</a>`);
    expect(doc).toContain('<title>نظام المشاغل النسائية: عبايات وفساتين | سين</title>');
    expect(doc).not.toContain('<form class="site-form"');
    expect(doc).not.toContain('lead-form.js');
    for (const word of ['سجل اهتمامك', 'عدد محدود', 'نجرّبها', 'تنفتح للكل']) expect(doc, word).not.toContain(word);
    expect(doc).toContain('999');
    // The other landing pages keep the plain sign-up link.
    expect(html('mens')).toContain('href="https://www.seentech.io/login?view=register" data-track="cta_page"');
  });

  it('every page links the other pages and the blog in its footer', () => {
    const doc = html('riyadh');
    for (const p of Object.values(SITE_PAGES)) if (p.path !== '/tailoring-software-riyadh') expect(doc).toContain(`href="${p.path}"`);
    expect(doc).toContain('/blog/');
  });
});
