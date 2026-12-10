import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSitePages } from '../build-site-pages';
import { SITE_PAGES } from './clusterLinks';
import { renderNotFoundPage } from './templates/notFoundPage';

// seen-seo-geo-final-gaps-task.md, phase 1 and question 1's default: the 404 page.
const doc = renderNotFoundPage();

describe('the 404 page', () => {
  it('says the page is not there, in the site pages\' look, with one H1', () => {
    expect(doc.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(doc).toContain('<h1>الصفحة اللي تدورها مو موجودة</h1>');
    expect(doc).toContain('<html lang="ar" dir="rtl">');
    // The site's one header and footer (seen-site-chrome-unify-task.md).
    expect(doc.match(/data-site-header/g)).toHaveLength(1);
    expect(doc.match(/data-site-footer/g)).toHaveLength(1);
  });

  it('is never indexed, on production too, and names no canonical address', () => {
    expect(doc.match(/<meta name="robots"/g)).toHaveLength(1);
    expect(doc).toContain('<meta name="robots" content="noindex">');
    expect(doc).not.toContain('rel="canonical"');
    expect(doc).not.toContain('og:url');
  });

  it('the way home, «ابدأ الآن», the site\'s pages and the blog', () => {
    expect(doc).toContain('<a class="btn btn-ink" href="/">الرئيسية</a>');
    expect(doc).toMatch(/<a class="btn btn-cta" href="https:\/\/www\.seentech\.io\/login\?view=register"[^>]*>ابدأ الآن<\/a>/);
    // The site's pages and the blog are in the footer now, not in a list above it.
    for (const page of Object.values(SITE_PAGES).filter((p) => p.kind !== 'home')) expect(doc).toContain(`<a href="${page.path}">${page.name}</a>`);
    expect(doc).toContain('<a href="/blog/">المدونة</a>');
    expect(doc).not.toContain('site-links');
  });

  it('it is served under any address: every link, script and picture starts at the root', () => {
    const refs = [...doc.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(10);
    for (const ref of refs) expect(ref, ref.slice(0, 60)).toMatch(/^(\/|https:\/\/|mailto:|data:)/);
  });

  it('no script written into the page (the site\'s CSP allows none)', () => {
    expect(doc).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/);
  });

  it('the build writes it as 404.html at the site\'s root, where Vercel and the local server look', async () => {
    const out = mkdtempSync(path.join(tmpdir(), 'seen-site-'));
    try {
      await buildSitePages('content/pages', 'content/blog', out);
      expect(existsSync(path.join(out, '404.html'))).toBe(true);
      expect(readFileSync(path.join(out, '404.html'), 'utf8')).toBe(doc);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);
});
