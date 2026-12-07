import { test, expect } from 'vitest';
import { AI_CRAWLERS, buildSitemapXml, buildRobotsTxt } from './sitemap';

test('sitemap wraps each url in a <url><loc> entry', () => {
  const xml = buildSitemapXml([{ url: 'https://www.seentech.io/blog/' }, { url: 'https://www.seentech.io/blog/how-to' }]);
  expect(xml).toContain('<loc>https://www.seentech.io/blog/</loc>');
  expect(xml).toContain('<loc>https://www.seentech.io/blog/how-to</loc>');
  expect(xml.trim().startsWith('<?xml')).toBe(true);
});

test('an entry with a lastmod gets a <lastmod> tag; one without gets none', () => {
  const xml = buildSitemapXml([
    { url: 'https://www.seentech.io/blog/how-to', lastmod: '2026-11-03T10:00:00Z' },
    { url: 'https://www.seentech.io/blog/category/management' },
  ]);
  expect(xml).toContain('<url><loc>https://www.seentech.io/blog/how-to</loc><lastmod>2026-11-03T10:00:00Z</lastmod></url>');
  expect(xml).toContain('<url><loc>https://www.seentech.io/blog/category/management</loc></url>');
});

// seen-aeo-ai-search-task.md, phase 1: the whole site is open on production
// (the home page and the site's pages are static now, not only the blog), and
// the AI crawlers are named, each by the token its company documents.
test('robots.txt allows the whole site and points at the sitemap when indexing is allowed', () => {
  const txt = buildRobotsTxt('https://www.seentech.io/sitemap.xml', true);
  expect(txt.startsWith('User-agent: *\nAllow: /\n')).toBe(true);
  expect(txt).not.toContain('Allow: /blog/');
  expect(txt).not.toContain('Disallow');
  expect(txt.trimEnd().endsWith('Sitemap: https://www.seentech.io/sitemap.xml')).toBe(true);
});

test('robots.txt names the AI crawlers, search and training, and allows each', () => {
  const txt = buildRobotsTxt('https://www.seentech.io/sitemap.xml', true);
  expect([...AI_CRAWLERS.search, ...AI_CRAWLERS.training].sort()).toEqual([
    'Applebot-Extended', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot',
    'GPTBot', 'Google-Extended', 'OAI-SearchBot', 'Perplexity-User', 'PerplexityBot',
  ]);
  // Blank-line separated groups: every group that names a crawler ends by allowing everything.
  const groups = txt.split(/\n\s*\n/).filter((g) => g.includes('User-agent:'));
  for (const name of [...AI_CRAWLERS.search, ...AI_CRAWLERS.training]) {
    const group = groups.find((g) => g.split('\n').includes(`User-agent: ${name}`));
    expect(group, name).toBeDefined();
    expect(group!.split('\n').filter((l) => !l.startsWith('#') && !l.startsWith('User-agent:')), name).toEqual(['Allow: /']);
  }
});

// A non-production build (staging, local) must never invite crawling --
// Disallow: / is the standard signal, and takes priority over any Allow.
test('robots.txt disallows everything when indexing is not allowed, regardless of sitemap url', () => {
  const txt = buildRobotsTxt('https://www.seentech.io/sitemap.xml', false);
  expect(txt).toContain('Disallow: /');
  expect(txt).toBe('User-agent: *\nDisallow: /\n');
  expect(txt).not.toContain('Sitemap:');
  for (const name of [...AI_CRAWLERS.search, ...AI_CRAWLERS.training]) expect(txt).not.toContain(name);
});
