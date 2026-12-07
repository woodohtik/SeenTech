import { CATEGORIES } from '../blog/categories';
import type { LoadedArticle } from '../blog/frontmatter';
import { SITE_ORIGIN } from '../blog/siteOrigin';
import { SITE_PAGES } from './clusterLinks';
import type { SitePageContent } from './pageContent';

/**
 * dist/llms.txt (seen-aeo-ai-search-task.md, phase 1 item 2): the site in
 * Markdown for an AI assistant that reads no JavaScript -- what Seen is, its
 * pages, and the published articles under their categories, newest first.
 * Written at build time from the same content files as the pages, so it
 * needs no hand editing. An article's line is its direct answer when it has
 * one (front matter "answer"), its description otherwise.
 */
export function buildLlmsTxt(pages: SitePageContent[], articles: LoadedArticle[]): string {
  const content = (path: string) => pages.find((p) => p.path === path)!;
  const out: string[] = ['# سين', '', `> ${content('/').description}`, '', '## صفحات الموقع', ''];
  for (const page of Object.values(SITE_PAGES)) {
    out.push(`- [${page.kind === 'home' ? 'الرئيسية' : page.name}](${SITE_ORIGIN}${page.path}): ${content(page.path).description}`);
  }
  out.push(`- [المدونة](${SITE_ORIGIN}/blog/): مقالات لصاحب محل التفصيل.`);
  for (const category of CATEGORIES) {
    const mine = articles
      .filter((a) => a.frontmatter.cluster === category.slug)
      .sort((x, y) => y.frontmatter.publishDate.localeCompare(x.frontmatter.publishDate));
    if (mine.length === 0) continue;
    out.push('', `## ${category.label}`, '');
    for (const a of mine) out.push(`- [${oneLine(a.frontmatter.title)}](${a.canonicalUrl}): ${oneLine(a.frontmatter.answer ?? a.frontmatter.metaDescription)}`);
  }
  return `${out.join('\n')}\n`;
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
