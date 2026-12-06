import { loadArticles, type LoadedArticle } from '../blog/frontmatter';
import { SITE_PAGES, type SitePageKey } from './clusterLinks';
import { mdBlock, mdInline } from './markdown';
import { loadSitePages, type SitePageContent } from './pageContent';
import { renderLandingPage } from './templates/landingPage';
import { renderWaitlistPage } from './templates/waitlistPage';
import type { RenderedSitePage } from './templates/pageShell';

export const pageKey = (path: string) => (Object.keys(SITE_PAGES) as SitePageKey[]).find((k) => SITE_PAGES[k].path === path)!;

/** A page with its Markdown turned to HTML and its related articles found (only those published by `now`). */
export async function renderedPage(page: SitePageContent, published: LoadedArticle[]): Promise<RenderedSitePage> {
  return {
    key: pageKey(page.path),
    page,
    introHtml: await mdInline(page.intro ?? page.subtitle ?? ''),
    sections: await Promise.all(page.sections.map(async (s, i) => ({ id: `s${i + 1}`, heading: s.heading, html: await mdBlock(s.body) }))),
    faq: await Promise.all(page.faq.map(async (f) => ({ q: f.q, aHtml: await mdInline(f.a), cta: !!f.cta }))),
    related: page.related.map((slug) => published.find((a) => a.slug === slug)).filter((a): a is LoadedArticle => !!a),
  };
}

export interface BuiltSitePage { key: SitePageKey; outPath: string; title: string; html: string }

/**
 * The six static pages' HTML (seen-seo-home-landing-pages-task.md, phase 2),
 * and the home page's content for the step that writes it into index.html.
 * Throws when a content file breaks a rule (scripts/site/pageContent.ts).
 */
export async function renderSitePages(pagesDir: string, blogDir: string, now: Date = new Date()): Promise<{ pages: BuiltSitePage[]; home: RenderedSitePage }> {
  const published = loadArticles(blogDir, now);
  const rendered = await Promise.all(loadSitePages(pagesDir, blogDir).map((p) => renderedPage(p, published)));
  const pages = rendered.filter((r) => r.page.kind !== 'home').map((r) => ({
    key: r.key,
    outPath: `${r.page.path.slice(1)}/index.html`,
    title: r.page.h1,
    html: r.page.kind === 'waitlist' ? renderWaitlistPage(r) : renderLandingPage(r),
  }));
  return { pages, home: rendered.find((r) => r.page.kind === 'home')! };
}
