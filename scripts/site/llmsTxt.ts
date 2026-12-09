import { BUSINESS_INFO } from '../../src/constants/businessInfo';
import { identitySentence, type IdentityInfo } from '../../src/constants/businessIdentity';
import { CATEGORIES } from '../blog/categories';
import type { LoadedArticle } from '../blog/frontmatter';
import { SITE_ORIGIN } from '../blog/siteOrigin';
import { SITE_PAGES } from './clusterLinks';
import { plainText } from './markdown';
import type { SitePageContent } from './pageContent';

/**
 * dist/llms.txt (seen-aeo-ai-search-task.md, phase 1 item 2): the site in
 * Markdown for an AI assistant that reads no JavaScript -- what Seen is, its
 * pages, and the published articles under their categories, newest first.
 * Written at build time from the same content files as the pages, so it
 * needs no hand editing. An article's line is its direct answer (front matter
 * "answer"), or the «الجواب المختصر» paragraph its body opens with, or its
 * description.
 *
 * It opens with who Seen is -- the company, its city, its unified number
 * (seen-geo-visibility-task.md, phase 1) -- and ends with «روابط», the official
 * accounts of src/constants/businessInfo.ts; with no account, no such section.
 */
export function buildLlmsTxt(pages: SitePageContent[], articles: LoadedArticle[], info: IdentityInfo = BUSINESS_INFO): string {
  const content = (path: string) => pages.find((p) => p.path === path)!;
  const out: string[] = [`# ${info.siteName}`, '', `> ${identitySentence(info)}`, '', content('/').description, '', '## صفحات الموقع', ''];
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
    for (const a of mine) out.push(`- [${oneLine(a.frontmatter.title)}](${a.canonicalUrl}): ${oneLine(a.frontmatter.answer ?? shortAnswerText(a.rawBody) ?? a.frontmatter.metaDescription)}`);
  }
  if (info.socialProfiles.length > 0) {
    out.push('', '## روابط', '', ...info.socialProfiles.map((p) => `- [${info.siteName} في ${p.name}](${p.url})`));
  }
  return `${out.join('\n')}\n`;
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The «الجواب المختصر» paragraph before an article's first section, as plain text (the article template shows it in a box). */
export function shortAnswerText(rawBody: string): string | null {
  const preamble = rawBody.split(/^## /m)[0];
  const paragraph = preamble.split(/\n\s*\n/).find((p) => p.trim().startsWith('**الجواب المختصر:**'));
  if (!paragraph) return null;
  return oneLine(plainText(paragraph.trim().replace(/^\*\*الجواب المختصر:\*\*\s*/, '')));
}
