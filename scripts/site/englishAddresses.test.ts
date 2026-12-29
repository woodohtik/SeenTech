import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { buildBlog } from '../build-blog';
import { buildSitePages, writeOldAddresses } from '../build-site-pages';
import { SITE_PAGES } from './clusterLinks';
import { articleAddresses, loadRedirectTable } from './redirects';

// seen-english-urls-task.md, phases 3 and 4: the site as it is built from the repository's own
// content, with every article out (the ones dated ahead too): every address it gives -- the
// sitemap, canonical, og:url, the structured data, llms.txt, and every link in a page -- is the
// new English one. The share images are not drawn here: they take a minute and hold no address.
vi.mock('../blog/ogImage', () => ({ renderOgImagePng: async () => Buffer.from('png') }));

const ORIGIN = 'https://www.seentech.io';
const ASCII = /^[\x21-\x7E]*$/;
let out = '';
const read = (file: string) => readFileSync(path.join(out, file), 'utf8');
function htmlFiles(dir = ''): string[] {
  return readdirSync(path.join(out, dir)).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(path.join(out, file)).isDirectory() ? htmlFiles(file) : name.endsWith('.html') ? [file] : [];
  });
}

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date('2027-06-01T00:00:00Z'), toFake: ['Date'] });
  out = mkdtempSync(path.join(tmpdir(), 'seen-english-'));
  await buildBlog('content/blog', out);
  await buildSitePages('content/pages', 'content/blog', out);
  writeOldAddresses(out);
}, 120_000);

afterAll(() => {
  vi.useRealTimers();
  rmSync(out, { recursive: true, force: true });
});

describe('the site as built', () => {
  const articles = articleAddresses('content/blog');
  const pages = Object.values(SITE_PAGES).filter((p) => p.kind !== 'home');

  test('the sitemap: every page and article at its English address, and no other writing of one', () => {
    const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    for (const loc of locs) expect(loc, loc).toMatch(ASCII);
    for (const loc of locs) expect(loc, loc).not.toContain('%');
    for (const page of pages) expect(locs, page.path).toContain(`${ORIGIN}${page.path}`);
    for (const article of articles) expect(locs, article.slug).toContain(`${ORIGIN}/blog/${article.slug}`);
    expect(new Set(locs).size).toBe(locs.length);
  });

  test('every article: its file, canonical, og:url and structured data are its English address', () => {
    for (const { slug } of articles) {
      const html = read(`blog/${slug}/index.html`);
      const address = `${ORIGIN}/blog/${slug}`;
      expect(html, slug).toContain(`<link rel="canonical" href="${address}">`);
      expect(html, slug).toContain(`<meta property="og:url" content="${address}">`);
      expect(html, slug).toContain(`"mainEntityOfPage":"${address}"`);
      expect(html, slug).toContain(`${ORIGIN}/blog/og/${slug}.png`);
    }
  });

  test('every page of the site: the same', () => {
    for (const page of pages) {
      const html = read(`${page.path.slice(1)}/index.html`);
      expect(html, page.path).toContain(`<link rel="canonical" href="${ORIGIN}${page.path}">`);
      expect(html, page.path).toContain(`<meta property="og:url" content="${ORIGIN}${page.path}">`);
    }
  });

  test('no page holds a link or an address of the site that is not plain English letters', () => {
    const files = htmlFiles();
    // seen-clothing-direction-task.md: the curtains page, its category and its ten articles are gone.
    expect(files.length).toBeGreaterThan(70);
    for (const file of files) {
      expect(file.replace(/\\/g, '/'), file).toMatch(ASCII);
      const html = read(file);
      const own = [...html.matchAll(/(?:href|src|content)="((?:https:\/\/www\.seentech\.io)?\/[^"]*)"/g)].map((m) => m[1]);
      const inData = [...html.matchAll(/"(https:\/\/www\.seentech\.io\/[^"]*)"/g)].map((m) => m[1]);
      for (const address of [...own, ...inData]) expect(address.split(/[?#]/)[0], `${file}: ${address}`).toMatch(ASCII);
      for (const address of [...own, ...inData]) expect(address.split(/[?#]/)[0], `${file}: ${address}`).not.toMatch(/%[0-9A-Fa-f]{2}/);
    }
  });

  test('every link inside the site leads to a page that is built', () => {
    const built = new Set(htmlFiles().map((f) => `/${f.replace(/\\/g, '/').replace(/(^|\/)index\.html$/, '')}`.replace(/\/$/, '') || '/'));
    const old = loadRedirectTable();
    for (const file of htmlFiles()) {
      for (const m of read(file).matchAll(/href="((?:https:\/\/www\.seentech\.io)?\/(?:blog\/)?[a-z0-9-]*)\/?(?:[?#][^"]*)?"/g)) {
        const address = m[1].replace(ORIGIN, '').replace(/(.)\/$/, '$1') || '/';
        expect(old.has(address), `${file}: ${address} is an old address`).toBe(false);
        if (address === '/' || address.startsWith('/blog')) expect(built.has(address) || address === '/', `${file}: ${address}`).toBe(true);
      }
    }
  });

  test('llms.txt names English addresses only', () => {
    const text = read('llms.txt');
    const addresses = [...text.matchAll(/https:\/\/www\.seentech\.io[^\s)]*/g)].map((m) => m[0]);
    expect(addresses.length).toBeGreaterThan(60);
    for (const address of addresses) expect(address, address).toMatch(/^https:\/\/www\.seentech\.io[a-z0-9/.-]*$/);
    for (const page of pages) expect(text, page.path).toContain(`${ORIGIN}${page.path}`);
  });

  test('the old addresses table is written beside the pages, for the local server', () => {
    const table = JSON.parse(read('redirects.json')) as Record<string, string>;
    expect(table['/الأسعار']).toBe('/pricing');
    expect(table['/blog/طريقة-أخذ-مقاسات-الثوب-بالمتر-خطوة-بخطوة']).toBe('/blog/how-to-measure-a-thobe');
    expect(Object.keys(table)).toHaveLength(loadRedirectTable().size);
  });
});
