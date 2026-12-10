import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSiteFooter, renderSiteHeader, SITE_CHROME_CSS, SITE_LOGO } from '../../src/site/siteChrome';
import { buildBlog } from '../build-blog';
import { buildSitePages } from '../build-site-pages';
import { renderSitePages } from './buildPages';
import { SITE_PAGES } from './clusterLinks';
import { renderHomeLanding } from './templates/homePage';

// seen-site-chrome-unify-task.md, phase 4: one header and one footer on every page of the site.
// The pages as the build writes them (the blog's, the site's and 404.html), and the home page
// as the Vite step writes it into index.html.

const ACTIVITY = new Set(['/mens-tailoring-software', '/womens-tailoring-software', '/curtains-upholstery-software', '/zatca-e-invoicing', '/tailoring-software-riyadh', '/tailoring-software-jeddah']);

let out = '';
const pages: Array<{ url: string; html: string }> = [];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(file).isDirectory() ? walk(file) : name.endsWith('.html') ? [file] : [];
  });
}

beforeAll(async () => {
  out = mkdtempSync(path.join(tmpdir(), 'seen-chrome-'));
  await buildBlog('content/blog', out);
  await buildSitePages('content/pages', 'content/blog', out);
  for (const file of walk(out)) {
    const url = '/' + path.relative(out, file).split(path.sep).join('/').replace(/index\.html$/, '').replace(/\.html$/, '');
    pages.push({ url, html: readFileSync(file, 'utf8') });
  }
  const { home } = await renderSitePages('content/pages', 'content/blog');
  pages.push({ url: '/', html: renderHomeLanding(home) });
}, 180_000);

afterAll(() => { if (out) rmSync(out, { recursive: true, force: true }); });

const header = (html: string) => html.slice(html.indexOf('<header class="sc-head"'), html.indexOf('</header>', html.indexOf('<header class="sc-head"')));
const current = (html: string) => [...header(html).matchAll(/<a href="([^"]+)"[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/g)].map((m) => m[2]);

describe('the site\'s one header and footer', () => {
  it('reaches every page: the home page, the blog, the activity pages, the price, «عن سين» and 404', () => {
    const urls = pages.map((p) => p.url);
    expect(urls).toEqual(expect.arrayContaining(['/', '/blog/', '/blog/search/', '/404', ...Object.values(SITE_PAGES).filter((p) => p.path !== '/').map((p) => `${p.path}/`)]));
    expect(pages.length).toBeGreaterThan(30);
  });

  it('every page has exactly one of each', () => {
    for (const { url, html } of pages) {
      expect(html.match(/data-site-header/g), url).toHaveLength(1);
      expect(html.match(/data-site-footer/g), url).toHaveLength(1);
    }
  });

  it('no page loads Google Fonts, draws a logo written into the page, or keeps the old list of the site\'s pages', () => {
    for (const { url, html } of pages) {
      expect(html, url).not.toContain('fonts.googleapis.com');
      expect(html, url).not.toContain('fonts.gstatic.com');
      expect(html, url).not.toMatch(/<img[^>]+src="data:/);
      expect(html, url).not.toContain('class="site-links"');
    }
  });

  it('the same logo on every page, from the same file', () => {
    for (const { url, html } of pages) {
      const logos = [...html.matchAll(/<a class="sc-logo"[^>]*>\s*<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
      expect(logos, url).toEqual([SITE_LOGO, SITE_LOGO]);
    }
  });

  it('marks «المدونة» on the blog, «لمن سين» on an activity\'s page, and nothing elsewhere', () => {
    for (const { url, html } of pages) {
      const path = url.replace(/\/$/, '') || '/';
      const expected = url.startsWith('/blog/') ? ['المدونة'] : ACTIVITY.has(path) ? ['لمن سين'] : [];
      expect(current(html), url).toEqual(expected);
    }
  });

  it('off the home page every tab goes back to the home page\'s section, so none is a dead «#»', () => {
    for (const { url, html } of pages.filter((p) => p.url !== '/')) {
      expect(header(html), url).not.toMatch(/href="#/);
      expect(header(html), url).toContain('<a class="sc-logo" href="/"');
    }
    const home = pages.find((p) => p.url === '/')!.html;
    expect(header(home)).toContain('<a href="#solution">');
  });

  it('every link the old list above the footer had is in the footer now (the pages lose no internal link)', () => {
    for (const { url, html } of pages) {
      const footer = html.slice(html.indexOf('<footer class="sc-foot"'));
      for (const page of Object.values(SITE_PAGES).filter((p) => p.path !== '/')) expect(footer, `${url} ${page.path}`).toContain(`href="${page.path}"`);
      expect(footer, url).toContain('href="/blog/"');
    }
  });

  it('the static pages carry the menu\'s script and the storage notice under the footer; the app draws its own', () => {
    for (const { url, html } of pages.filter((p) => p.url !== '/')) {
      expect(html, url).toContain('<script src="/assets/site-nav.js" defer></script>');
      expect(html, url).toContain('data-consent-banner');
    }
    expect(renderSiteFooter({ onHome: true })).not.toContain('site-nav.js');
    expect(renderSiteFooter({ staticPage: false })).not.toContain('data-consent-banner');
  });

  it('in English the header reads left to right, in Urdu right to left, with the page\'s language', () => {
    expect(renderSiteHeader({ current: 'legal', lang: 'en' })).toMatch(/<header class="sc-head" data-site-header dir="ltr" lang="en">/);
    expect(renderSiteHeader({ current: 'legal', lang: 'en' })).toContain('>Blog</a>');
    expect(renderSiteHeader({ current: 'legal', lang: 'ur' })).toMatch(/dir="rtl" lang="ur"/);
  });

  it('its styles are all under its own names, so neither the app nor a page is touched', () => {
    const css = SITE_CHROME_CSS.replace(/@font-face\{[^}]*\}/g, '').replace(/@media[^{]+\{/g, '');
    const selectors = css.split('}').map((r) => r.split('{')[0].trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(30);
    for (const group of selectors) for (const sel of group.split(',')) expect(sel.trim(), group).toMatch(/^(\.sc-|\.seen-consent\b)/);
  });
});
