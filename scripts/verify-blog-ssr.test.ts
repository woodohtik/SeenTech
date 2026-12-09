import { describe, expect, test } from 'vitest';
import { renderSitePages } from './site/buildPages';
import { SITE_PAGES } from './site/clusterLinks';
import { sitePageProblems } from './verify-blog-ssr';

// seen-seo-home-landing-pages-task.md, phase 5: the check that runs on the
// build and on a live site -- it passes the pages as built and names each fault.
const ld = (type: string) => `<script type="application/ld+json">{"@type":"${type}"}</script>`;
const page = (body: string, head = '<link rel="canonical" href="https://www.seentech.io/tailoring-software-jeddah">') =>
  `<html><head>${head}${ld('BreadcrumbList')}${ld('FAQPage')}</head><body>${body}</body></html>`;

describe('sitePageProblems', () => {
  test('the pages as built have none', async () => {
    const { pages } = await renderSitePages('content/pages', 'content/blog', new Date('2026-12-07T00:00:00Z'));
    expect(pages).toHaveLength(Object.keys(SITE_PAGES).length - 1);
    for (const p of pages) expect(sitePageProblems(p.html, `/${p.outPath.replace('/index.html', '')}`), p.outPath).toEqual([]);
  });

  test('no H1, two H1s and an empty H1 are each named', () => {
    expect(sitePageProblems(page('<p>نص</p>'), '/tailoring-software-jeddah')).toEqual(['0 H1 (one expected)']);
    expect(sitePageProblems(page('<h1>أ</h1><h1 class="x">ب</h1>'), '/tailoring-software-jeddah')).toEqual(['2 H1 (one expected)']);
    expect(sitePageProblems(page('<h1><span> </span></h1>'), '/tailoring-software-jeddah')).toEqual(['the H1 is empty']);
  });

  test('a missing or wrong canonical is named; an encoded one is the same address', () => {
    expect(sitePageProblems(page('<h1>أ</h1>', ''), '/tailoring-software-jeddah')).toEqual(['no canonical']);
    expect(sitePageProblems(page('<h1>أ</h1>', '<link rel="canonical" href="https://www.seentech.io/">'), '/tailoring-software-jeddah')[0]).toMatch(/^canonical is /);
    const encoded = `<link rel="canonical" href="https://www.seentech.io${encodeURI('/tailoring-software-jeddah')}">`;
    expect(sitePageProblems(page('<h1>أ</h1>', encoded), '/tailoring-software-jeddah')).toEqual([]);
  });

  test('structured data that does not parse, or is not there, is named', () => {
    const broken = page('<h1>أ</h1>').replace('{"@type":"FAQPage"}', '{"@type":');
    expect(sitePageProblems(broken, '/tailoring-software-jeddah')).toEqual(['structured data that does not parse', 'no FAQPage structured data']);
    expect(sitePageProblems(page('<h1>أ</h1>', '<link rel="canonical" href="https://www.seentech.io/">'), '/')).toEqual([
      'no Organization structured data', 'no SoftwareApplication structured data',
    ]);
  });
});
