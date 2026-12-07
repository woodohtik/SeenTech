import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildBlog } from '../build-blog';
import { SITE_PAGES, type SitePageKey } from './clusterLinks';
import { PAGE_DATES_FILE, pageFile, pageFingerprint, pageLastmods, readPageDates, refreshedPageDates } from './pageDates';

// seen-seo-geo-final-gaps-task.md, phase 2 item 2: the nine pages have a <lastmod> in sitemap.xml,
// the date of the last commit on each one's file, written down in content/pages/lastmod.json.
const PAGES = 'content/pages';
const keys = Object.keys(SITE_PAGES) as SitePageKey[];

describe('the pages\' dates as written down', () => {
  const dates = readPageDates(PAGES);

  it('a date for each of the nine pages, and for nothing else', () => {
    expect(Object.keys(dates).sort()).toEqual(keys.map(pageFile).sort());
    for (const file of Object.keys(dates)) expect(dates[file].lastmod, file).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each(keys.map((k) => [pageFile(k)]))('%s is the text its date was taken for', (file) => {
    expect(dates[file]?.sha256, `${file} changed since its date was written down: run "npx tsx scripts/site/pageDates.ts --write" and commit ${PAGE_DATES_FILE} with it`)
      .toBe(pageFingerprint(PAGES, file));
  });

  it('no date is in the future', () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    for (const file of Object.keys(dates)) expect(dates[file].lastmod <= tomorrow, file).toBe(true);
  });
});

describe('writing the dates down again', () => {
  const copyOfPages = () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'seen-pages-'));
    for (const file of [...keys.map(pageFile), PAGE_DATES_FILE]) copyFileSync(path.join(PAGES, file), path.join(dir, file));
    return dir;
  };

  it('a page that did not change keeps its date; a changed one gets a new date and a new fingerprint', () => {
    const dir = copyOfPages();
    try {
      const before = readPageDates(dir);
      const changed = pageFile('pricing');
      writeFileSync(path.join(dir, changed), `${readFileSync(path.join(dir, changed), 'utf8')}\nسطر جديد.\n`);
      const after = refreshedPageDates(dir, () => '2027-01-15');
      for (const file of Object.keys(before)) {
        if (file === changed) continue;
        expect(after[file], file).toEqual(before[file]);
      }
      expect(after[changed].lastmod).toBe('2027-01-15');
      expect(after[changed].sha256).not.toBe(before[changed].sha256);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('line ends do not make a page a changed one', () => {
    const dir = copyOfPages();
    try {
      const file = pageFile('about');
      writeFileSync(path.join(dir, file), readFileSync(path.join(dir, file), 'utf8').replace(/\n/g, '\r\n'));
      expect(pageFingerprint(dir, file)).toBe(pageFingerprint(PAGES, file));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('sitemap.xml', () => {
  it('every one of the nine pages has its date', async () => {
    const lastmods = pageLastmods(PAGES);
    expect(Object.keys(lastmods).sort()).toEqual(Object.values(SITE_PAGES).map((p) => p.path).sort());
    const content = mkdtempSync(path.join(tmpdir(), 'blog-content-'));
    const out = mkdtempSync(path.join(tmpdir(), 'blog-out-'));
    try {
      copyFileSync('scripts/blog/__fixtures__/sample-article.md', path.join(content, 'sample-article.md'));
      await buildBlog(content, out);
      const xml = readFileSync(path.join(out, 'sitemap.xml'), 'utf8');
      for (const page of Object.values(SITE_PAGES)) {
        expect(xml, page.path).toContain(`<url><loc>https://www.seentech.io${page.path}</loc><lastmod>${lastmods[page.path]}</lastmod></url>`);
      }
      // The blog's own entries are dated by their articles, as before.
      expect(xml).toContain('<url><loc>https://www.seentech.io/blog/</loc><lastmod>2026-11-03</lastmod></url>');
    } finally {
      rmSync(content, { recursive: true, force: true });
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);
});
