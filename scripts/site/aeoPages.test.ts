import { describe, expect, it } from 'vitest';
import { renderIndexPage } from '../blog/templates/indexPage';
import { renderSitePages } from './buildPages';
import { SITE_PAGES } from './clusterLinks';
import { buildHomeJsonLd } from './jsonLd';
import { SITE_PRICE_SAR } from './sitePrice';
import { renderHomeLanding } from './templates/homePage';

// seen-aeo-ai-search-task.md, phase 2: «الأسعار» and «عن سين», built by the
// same builder as the six pages (two files in content/pages), with the price
// and the company's details in the text and in the structured data.
const NOW = new Date('2026-12-07T09:00:00Z');
const built = await renderSitePages('content/pages', 'content/blog', NOW);
const html = (key: keyof typeof SITE_PAGES) => built.pages.find((p) => p.key === key)!.html;
const jsonLd = (doc: string) => [...doc.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const text = (doc: string) => doc.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');

describe('«الأسعار»', () => {
  const doc = html('pricing');

  it('is a page of the site at /pricing', () => {
    expect(SITE_PAGES.pricing).toEqual({ path: '/pricing', name: 'الأسعار', kind: 'landing' });
    expect(built.pages.find((p) => p.key === 'pricing')!.outPath).toBe('pricing/index.html');
    expect(doc.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it('states the price in the text, and no other amount', () => {
    const amounts = [...text(doc).matchAll(/(\d[\d,]*)\s*ريال/g)].map((m) => m[1]);
    expect(amounts.length).toBeGreaterThan(0);
    expect(new Set(amounts)).toEqual(new Set([String(SITE_PRICE_SAR)]));
  });

  it('says what the subscription covers, the trial and the guarantee, as the home page does', () => {
    const t = text(doc);
    for (const part of ['ربط زاتكا', 'التجهيز', 'التدريب', 'تجربة 14 يوم', 'ضمان استرجاع 30 يوم', 'لأول 10 محلات']) expect(t, part).toContain(part);
  });

  it('has four questions, and the offer in the structured data', () => {
    const data = jsonLd(doc);
    expect(data.map((d) => d['@type'])).toEqual(['BreadcrumbList', 'FAQPage', 'SoftwareApplication']);
    expect(data[1].mainEntity).toHaveLength(4);
    expect(data[2].offers).toMatchObject({ '@type': 'Offer', price: String(SITE_PRICE_SAR), priceCurrency: 'SAR', url: 'https://www.seentech.io/pricing' });
    // No rating and no review: there are none.
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|"review"/);
  });
});

describe('«عن سين»', () => {
  const doc = html('about');

  it('is a page of the site at /about', () => {
    expect(SITE_PAGES.about).toEqual({ path: '/about', name: 'عن سين', kind: 'landing' });
    expect(built.pages.find((p) => p.key === 'about')!.outPath).toBe('about/index.html');
    expect(doc.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it('says who runs Seen, where, and how to reach it', () => {
    const t = text(doc);
    for (const part of ['شركة سين تكنولوجي', 'جدة', 'info@seentech.io', '@getseentech']) expect(t, part).toContain(part);
    expect(doc).toContain('href="mailto:info@seentech.io"');
    // A Latin handle in an Arabic line: without its own direction the «@» lands at the wrong end.
    expect(doc).toContain('.site-page .prose a[href^="https://x.com/"]{direction:ltr;unicode-bidi:isolate;display:inline-block}');
    expect(doc.match(/<a href="https:\/\/x\.com\/getseentech">@getseentech<\/a>/g)).toHaveLength(2);
  });

  it('carries the whole Organization, the same one as the home page, with the accounts that exist', () => {
    const data = jsonLd(doc);
    expect(data.map((d) => d['@type'])).toEqual(['BreadcrumbList', 'FAQPage', 'Organization']);
    expect(data[2]).toEqual(buildHomeJsonLd()[0]);
    expect(data[2]).toMatchObject({ legalName: 'شركة سين تكنولوجي', address: { addressLocality: 'جدة', addressCountry: 'SA' }, sameAs: ['https://x.com/getseentech', 'https://www.linkedin.com/company/getseentech', 'https://www.crunchbase.com/organization/seen-seentech-io'] });
  });
});

describe('the two pages are linked from every page', () => {
  const links = ['<a href="/pricing"', '<a href="/about"'];

  it('the other pages of the site', () => {
    for (const page of built.pages.filter((p) => p.key !== 'pricing' && p.key !== 'about')) for (const link of links) expect(page.html, `${page.key} ${link}`).toContain(link);
  });

  it("the home page's footer", () => {
    const home = renderHomeLanding(built.home);
    expect(home).toContain('<a href="/pricing" data-page>الأسعار</a>');
    expect(home).toContain('<a href="/about" data-page>عن سين</a>');
  });

  it("the blog's footer", () => {
    const blog = renderIndexPage([]);
    const footer = blog.slice(blog.indexOf('<footer class="sc-foot"'));
    expect(footer.length).toBeLessThan(blog.length);
    for (const link of links) expect(footer, link).toContain(link);
  });
});
