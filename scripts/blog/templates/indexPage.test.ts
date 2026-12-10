import { test, expect, afterEach } from 'vitest';
import { renderIndexPage, renderCategoryPage } from './indexPage';
import { CATEGORIES } from '../categories';
import { blogConfig } from '../../../content/blog.config';

const originalConfig = { ...blogConfig };
const originalVercelEnv = process.env.VERCEL_ENV;
const originalBlogSiteUrl = process.env.BLOG_SITE_URL;
afterEach(() => {
  Object.assign(blogConfig, originalConfig);
  if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = originalVercelEnv;
  if (originalBlogSiteUrl === undefined) delete process.env.BLOG_SITE_URL;
  else process.env.BLOG_SITE_URL = originalBlogSiteUrl;
});

const article = { slug: 'how-to', canonicalUrl: 'https://www.seentech.io/blog/how-to', readTimeMinutes: 3,
  frontmatter: { title: 'كيف تتابع الطلبات؟', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-03', related: [] },
  rawBody: '' } as any;

test('index page lists every article title', () => {
  expect(renderIndexPage([article])).toContain('كيف تتابع الطلبات؟');
});

test('index page renders all eight category chips regardless of article count', () => {
  const html = renderIndexPage([]);
  for (const c of CATEGORIES) expect(html).toContain(c.label);
});

test('category page with no articles shows a "coming soon" state, not an empty grid', () => {
  const html = renderCategoryPage(CATEGORIES[0], []);
  expect(html).toContain('قريباً');
});

test('category page with articles lists them and omits the coming-soon state', () => {
  const html = renderCategoryPage(CATEGORIES.find(c => c.slug === 'orders')!, [article]);
  expect(html).toContain('كيف تتابع الطلبات؟');
  expect(html).not.toContain('قريباً');
});

test('cta buttons say "ابدأ الآن" on both page types', () => {
  expect(renderIndexPage([article])).toContain('ابدأ الآن');
  expect(renderCategoryPage(CATEGORIES[0], [])).toContain('ابدأ الآن');
});

test('index page chips carry data-f and the grid cards carry data-pillar, for the instant client-side filter', () => {
  const html = renderIndexPage([article]);
  expect(html).toContain('data-f="orders"');
  expect(html).toContain('data-pillar="orders"');
  expect(html).toContain('<script src="/blog/blog.js" defer></script>');
});

test('index page marks the body with data-blog-page="index" so the external chip filter attaches', () => {
  expect(renderIndexPage([article])).toContain('data-blog-page="index"');
});

test('category page marks its own chip active, not "الكل", and does not mark the body as the index page', () => {
  const html = renderCategoryPage(CATEGORIES.find(c => c.slug === 'orders')!, [article]);
  const ordersChipStart = html.indexOf('data-f="orders"');
  const ordersChipTagStart = html.lastIndexOf('<a class="chip', ordersChipStart);
  expect(html.slice(ordersChipTagStart, ordersChipStart)).toContain(' on');
  expect(html).not.toContain('data-blog-page="index"');
  expect(html).toContain('data-blog-page="category"');
});

test('index page cta panel omits the WhatsApp button when whatsappNumber is unset', () => {
  blogConfig.whatsappNumber = '';
  // (The footer's support number is the business's own line, not this button.)
  expect(renderIndexPage([article])).not.toMatch(/wa\.me\/"|data-track="whatsapp/);
});

test('byline date formats correctly even when publishDate carries a time component', () => {
  const withTime = { ...article, frontmatter: { ...article.frontmatter, publishDate: '2026-11-04T23:25:00+03:00' } };
  const html = renderIndexPage([withTime]);
  expect(html).toContain('4 نوفمبر 2026');
});

// Regression (I8): formatArabicDate must use Riyadh-local time, not UTC --
// see articlePage.test.ts's identical case for the full rationale.
test('byline date shows the Riyadh-local day, not the UTC day, near a midnight boundary', () => {
  const nearMidnight = { ...article, frontmatter: { ...article.frontmatter, publishDate: '2026-11-05T00:30:00+03:00' } };
  const html = renderIndexPage([nearMidnight]);
  expect(html).toContain('5 نوفمبر 2026');
  expect(html).not.toContain('4 نوفمبر 2026');
});

test('card title and description are HTML-escaped', () => {
  const dangerous = { ...article, frontmatter: { ...article.frontmatter, title: 'عنوان <script>', metaDescription: 'وصف "خاص"' } };
  const html = renderIndexPage([dangerous]);
  expect(html).toContain('عنوان &lt;script&gt;');
  expect(html).toContain('وصف &quot;خاص&quot;');
});

// Staging/local builds must never invite search engines to crawl them --
// only the real production build is the canonical copy of this content.
test('index and category pages carry a noindex meta tag outside of a production build', () => {
  process.env.VERCEL_ENV = 'preview';
  expect(renderIndexPage([article])).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(renderCategoryPage(CATEGORIES[0], [])).toContain('<meta name="robots" content="noindex, nofollow">');
});

test('index and category pages omit the noindex meta tag on a production build', () => {
  process.env.VERCEL_ENV = 'production';
  expect(renderIndexPage([article])).not.toContain('noindex');
  expect(renderCategoryPage(CATEGORIES[0], [])).not.toContain('noindex');
});

// Category chips and the search form are internal navigation -- they must
// stay on whichever origin served this build, unlike canonical/JSON-LD/
// sitemap URLs which intentionally stay pinned to production (see
// getSiteUrl's comment in shared.ts).
// The first page has a share image since seen-seo-geo-final-gaps-task.md (its tests are at the end of this file);
// a category page is still the small card with no image.
test('index and category pages carry og:type=website; a category page a Twitter Card without an image', () => {
  const indexHtml = renderIndexPage([article]);
  const categoryHtml = renderCategoryPage(CATEGORIES[0], []);
  for (const html of [indexHtml, categoryHtml]) expect(html).toContain('<meta property="og:type" content="website">');
  expect(categoryHtml).toContain('<meta name="twitter:card" content="summary">');
  expect(categoryHtml).not.toContain('twitter:image');
  expect(indexHtml).toContain('<meta name="twitter:title" content="مدونة سين | دليل صاحب محل التفصيل">');
});

test('chips nav and search form follow BLOG_SITE_URL, not a hardcoded production domain', () => {
  process.env.VERCEL_ENV = 'preview';
  process.env.BLOG_SITE_URL = 'https://staging.seentech.io';
  const html = renderIndexPage([article]);
  // The site's header (src/site/siteChrome.ts) links from the root, so it stays on the page's own host.
  expect(html).toContain('class="sc-logo" href="/"');
  expect(html).toContain('href="https://staging.seentech.io/blog/category/orders"');
  expect(html).toContain('action="https://staging.seentech.io/blog/search"');
  expect(html).not.toContain('href="https://www.seentech.io/blog/category/orders"');
});

// seen-seo-geo-final-gaps-task.md, phase 2 item 1: the blog's first page had no share image,
// so its link was sent in WhatsApp and X with no picture.
test('the blog\'s first page names its share image, the large card and its own address', () => {
  const html = renderIndexPage([article]);
  expect(html).toContain('<meta property="og:image" content="https://www.seentech.io/blog/share.png">');
  expect(html).toContain('<meta name="twitter:image" content="https://www.seentech.io/blog/share.png">');
  expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  expect(html).toContain('<meta property="og:url" content="https://www.seentech.io/blog/">');
  expect(html.match(/property="og:image"/g)).toHaveLength(1);
});

test('the share image is always the public address, on a staging build too', () => {
  process.env.BLOG_SITE_URL = 'https://staging.example.test';
  expect(renderIndexPage([article])).toContain('<meta property="og:image" content="https://www.seentech.io/blog/share.png">');
});

test('a category page is as it was: the small card, no image', () => {
  const html = renderCategoryPage(CATEGORIES[0], [article]);
  expect(html).toContain('<meta name="twitter:card" content="summary">');
  expect(html).not.toContain('og:image');
});
