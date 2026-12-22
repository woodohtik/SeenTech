import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../blog/categories';
import { loadArticles } from '../blog/frontmatter';
import { parseArticleSections } from '../blog/parseArticleSections';
import { renderArticlePage } from '../blog/templates/articlePage';
import { renderCategoryPage, renderIndexPage } from '../blog/templates/indexPage';
import { escapeHtml } from '../blog/templates/shared';
import { renderSitePages } from './buildPages';
import { renderHomeLanding } from './templates/homePage';

// seen-seo-fixes-2026-12-22-task.md, items 2 and 3: the pages of sitemap.xml (as build-blog.ts lists them: the home
// page, the site's pages, the blog, its articles and its categories that have articles), rendered as the build
// writes them, have no two alike in <title> or description, and no title over 60 characters.
const titleOf = (html: string) => /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';
const descriptionOf = (html: string) => /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function sitemapPages(): Promise<[string, string][]> {
  const { pages, home } = await renderSitePages('content/pages', 'content/blog');
  const articles = loadArticles('content/blog');
  // The home page's head is index.html's, written by viteHomePlugin from content/pages/home.md.
  const homeHead = `<title>${escapeHtml(home.page.title)}</title><meta name="description" content="${escapeHtml(home.page.description)}">`;
  const all: [string, string][] = [['/', homeHead + renderHomeLanding(home)], ...pages.map((p): [string, string] => [`/${p.outPath.replace(/\/index\.html$/, '')}`, p.html]), ['/blog', renderIndexPage(articles)]];
  for (const a of articles) all.push([`/blog/${a.slug}`, renderArticlePage(a, await parseArticleSections(a.rawBody), articles)]);
  for (const c of CATEGORIES) {
    const inCategory = articles.filter((a) => a.frontmatter.cluster === c.slug);
    if (inCategory.length) all.push([`/blog/category/${c.slug}`, renderCategoryPage(c, inCategory)]);
  }
  return all;
}

const alike = (all: [string, string][], read: (html: string) => string) => {
  const by = new Map<string, string[]>();
  for (const [url, html] of all) by.set(read(html), [...(by.get(read(html)) ?? []), url]);
  return [...by].filter(([, urls]) => urls.length > 1).map(([value, urls]) => `${value} <- ${urls.join(', ')}`);
};

describe('the sitemap\'s pages: a title and a description of their own', () => {
  it('none alike, every one present, no title over 60 characters', async () => {
    const all = await sitemapPages();
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter(([, h]) => !titleOf(h) || !descriptionOf(h)).map(([u]) => u), 'a title and a description').toEqual([]);
    expect(alike(all, titleOf), 'the same <title>').toEqual([]);
    expect(alike(all, descriptionOf), 'the same description').toEqual([]);
    expect(all.filter(([, h]) => decode(titleOf(h)).length > 60).map(([u, h]) => `${u}: ${decode(titleOf(h)).length}`), 'over 60 characters').toEqual([]);
  }, 120_000);
});
