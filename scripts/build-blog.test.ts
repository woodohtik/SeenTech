import { test, expect, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildBlog } from './build-blog';

const originalVercelEnv = process.env.VERCEL_ENV;
afterEach(() => {
  if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = originalVercelEnv;
});

test('end to end: one fixture article produces index, its own page, its category page, and all eight category pages', async () => {
  const contentDir = mkdtempSync(path.join(tmpdir(), 'blog-content-'));
  copyFileSync(
    path.join(__dirname, 'blog/__fixtures__/sample-article.md'),
    path.join(contentDir, 'sample-article.md'),
  );
  writeFileSync(
    path.join(contentDir, 'far-future.md'),
    '---\ntitle: "مقالة مستقبلية"\nmeta_description: "لا يجب أن تظهر الآن"\ncluster: orders\npublish_date: "2099-01-01T00:00:00Z"\nrelated: []\n---\n\nنص.',
  );

  const outDir = mkdtempSync(path.join(tmpdir(), 'blog-out-'));
  await buildBlog(contentDir, outDir);

  expect(readFileSync(path.join(outDir, 'blog/index.html'), 'utf8')).toContain('<title>');
  expect(existsSync(path.join(outDir, 'blog/sample-article/index.html'))).toBe(true);
  expect(readFileSync(path.join(outDir, 'blog/category/orders/index.html'), 'utf8')).not.toContain('قريباً');
  expect(readFileSync(path.join(outDir, 'blog/category/management/index.html'), 'utf8')).toContain('قريباً');
  expect(existsSync(path.join(outDir, 'blog/og/sample-article.png'))).toBe(true);
  // The blog's own share image (seen-seo-geo-final-gaps-task.md), a PNG as the articles' are.
  expect(readFileSync(path.join(outDir, 'blog/share.png')).subarray(1, 4).toString('latin1')).toBe('PNG');
  expect(readFileSync(path.join(outDir, 'blog/index.html'), 'utf8')).toContain('<meta property="og:image" content="https://www.seentech.io/blog/share.png">');
  expect(existsSync(path.join(outDir, 'blog/search-index.json'))).toBe(true);
  expect(readFileSync(path.join(outDir, 'sitemap.xml'), 'utf8')).toContain('sample-article');
  expect(readFileSync(path.join(outDir, 'blog/blog.js'), 'utf8')).toContain('window.dataLayer');
  expect(existsSync(path.join(outDir, 'blog/blog-config.js'))).toBe(true);
  expect(existsSync(path.join(outDir, 'blog/far-future/index.html'))).toBe(false);
  expect(readFileSync(path.join(outDir, 'blog/index.html'), 'utf8')).not.toContain('far-future');
  // One more picture to draw than before: the whole suite running beside it took this past 15 seconds.
}, 40000);

test('sitemap gives the index and the article a lastmod from the article\'s publishDate', async () => {
  const contentDir = mkdtempSync(path.join(tmpdir(), 'blog-content-'));
  copyFileSync(
    path.join(__dirname, 'blog/__fixtures__/sample-article.md'),
    path.join(contentDir, 'sample-article.md'),
  );
  const outDir = mkdtempSync(path.join(tmpdir(), 'blog-out-'));
  await buildBlog(contentDir, outDir);

  const sitemapXml = readFileSync(path.join(outDir, 'sitemap.xml'), 'utf8');
  expect(sitemapXml).toContain('<url><loc>https://www.seentech.io/blog/sample-article</loc><lastmod>2026-11-03</lastmod></url>');
  expect(sitemapXml).toContain('<url><loc>https://www.seentech.io/blog/</loc><lastmod>2026-11-03</lastmod></url>');
  // seen-seo-home-landing-pages-task.md, phase 2: the home page and the pages (the curtains page is gone: seen-clothing-direction-task.md).
  for (const page of ['', 'mens-tailoring-software', 'zatca-e-invoicing', 'tailoring-software-riyadh', 'tailoring-software-jeddah', 'womens-tailoring-software']) {
    expect(sitemapXml).toContain(`<loc>https://www.seentech.io/${page}</loc>`);
  }
  expect(sitemapXml).not.toContain('curtains');
  expect(sitemapXml).toContain('<url><loc>https://www.seentech.io/blog/category/orders</loc><lastmod>2026-11-03</lastmod></url>');
  // seen-legal-final-decisions-2026-12-07.md, phase 1: the four policies, dated by their version.
  // seen-leads-sheet-crm-task.md (Q5): the privacy policy moved alone, on 10 December.
  for (const [page, day] of [['privacy', '2026-12-10'], ['terms', '2026-12-07'], ['refund', '2026-12-07'], ['cookies', '2026-12-07']]) {
    expect(sitemapXml).toContain(`<url><loc>https://www.seentech.io/${page}</loc><lastmod>${day}</lastmod></url>`);
  }
});

// A category with no articles renders a "coming soon" page (thin content)
// -- it's still reachable and crawlable, but submitting it in the sitemap
// invites search engines to index thin/duplicate content ahead of real
// pages. Excluding it from the sitemap doesn't noindex it; it's just not
// advertised as a page worth crawling.
test('an empty category page is still built but excluded from the sitemap', async () => {
  const contentDir = mkdtempSync(path.join(tmpdir(), 'blog-content-'));
  copyFileSync(
    path.join(__dirname, 'blog/__fixtures__/sample-article.md'),
    path.join(contentDir, 'sample-article.md'),
  );
  const outDir = mkdtempSync(path.join(tmpdir(), 'blog-out-'));
  await buildBlog(contentDir, outDir);

  expect(existsSync(path.join(outDir, 'blog/category/management/index.html'))).toBe(true);
  const sitemapXml = readFileSync(path.join(outDir, 'sitemap.xml'), 'utf8');
  expect(sitemapXml).not.toContain('category/management');
});

test('robots.txt disallows all crawling outside of a production build', async () => {
  process.env.VERCEL_ENV = 'preview';
  const contentDir = mkdtempSync(path.join(tmpdir(), 'blog-content-'));
  copyFileSync(
    path.join(__dirname, 'blog/__fixtures__/sample-article.md'),
    path.join(contentDir, 'sample-article.md'),
  );
  const outDir = mkdtempSync(path.join(tmpdir(), 'blog-out-'));
  await buildBlog(contentDir, outDir);

  const robotsTxt = readFileSync(path.join(outDir, 'robots.txt'), 'utf8');
  expect(robotsTxt).toContain('Disallow: /');
  expect(robotsTxt).not.toContain('Sitemap:');
});

test('robots.txt allows indexing on a production build', async () => {
  process.env.VERCEL_ENV = 'production';
  const contentDir = mkdtempSync(path.join(tmpdir(), 'blog-content-'));
  copyFileSync(
    path.join(__dirname, 'blog/__fixtures__/sample-article.md'),
    path.join(contentDir, 'sample-article.md'),
  );
  const outDir = mkdtempSync(path.join(tmpdir(), 'blog-out-'));
  await buildBlog(contentDir, outDir);

  const robotsTxt = readFileSync(path.join(outDir, 'robots.txt'), 'utf8');
  expect(robotsTxt).toContain('User-agent: *\nAllow: /\n');
  expect(robotsTxt).toContain('User-agent: OAI-SearchBot');
  expect(robotsTxt).toContain('Sitemap:');
});

test('throws with the offending filename when a content directory has an invalid cluster', async () => {
  const badDir = mkdtempSync(path.join(tmpdir(), 'blog-bad-'));
  writeFileSync(path.join(badDir, 'bad.md'), '---\ntitle: "ق"\nmeta_description: "و"\ncluster: nope\npublish_date: "2026-11-03"\nrelated: []\n---\n\nنص.');
  const outDir = mkdtempSync(path.join(tmpdir(), 'blog-out-'));
  await expect(buildBlog(badDir, outDir)).rejects.toThrow(/bad\.md/);
});
