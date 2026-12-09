/**
 * The «الصفحات» tab of the blog screen (seen-seo-home-landing-pages-task.md,
 * phase 6): the site's seven pages (content/pages/) read and saved through
 * GitHub like the articles, in fields, with the build's own checks run on
 * every save (scripts/site/pageContent.ts) -- a page that breaks one is
 * refused, in words, and nothing is written.
 *
 * What cannot change from here: the address, the kind of page and its target
 * keyword (a changed address breaks links and the search index), the number
 * of sections and questions, and which pages exist; on the home page also
 * how many items each of its sections has, their links and the kinds of
 * work's states (sitePagesHomeFields.ts). A save is one commit
 * tagged [blog-pending]: the sweep, or «انشر الآن», builds once for all of
 * them. Like the blog it writes from the main site only (blogWritesAllowed).
 */
import { parseArticleFrontmatter, type LoadedArticle } from '../../scripts/blog/frontmatter.ts';
import { SITE_ORIGIN } from '../../scripts/blog/siteOrigin.ts';
import { renderedPage } from '../../scripts/site/buildPages.ts';
import { SITE_PAGES, type SitePageKey } from '../../scripts/site/clusterLinks.ts';
import { checkSitePage, parseSitePage, serializeSitePage, type SitePageContent } from '../../scripts/site/pageContent.ts';
import { homePreviewDocument } from '../../scripts/site/templates/homePage.ts';
import { renderLandingPage } from '../../scripts/site/templates/landingPage.ts';
import { renderWaitlistPage } from '../../scripts/site/templates/waitlistPage.ts';
import * as blogGitHub from './blogGitHub.ts';
import { BLOG_PENDING_TAG } from './blogSweep';
import { blogWritesAllowed, refuseBlogWrite } from './blogWrites.ts';
import { respondWithBlogGitHubFailure } from './blogGitHubFailure.ts';
import { applyHomeFields, homeFieldsOf, homeProblemInArabic, type HomeFields } from './sitePagesHomeFields.ts';

/** What the screen may change. */
export interface SitePageFields {
  title: string; description: string; h1: string; intro: string;
  sections: { heading: string; body: string }[];
  faq: { q: string; a: string }[];
  related: string[];
  /** The home page only: the text of its own sections (sitePagesHomeFields.ts). */
  home?: HomeFields;
}

export const pageFile = (key: SitePageKey) => (SITE_PAGES[key].path === '/' ? 'home.md' : `${SITE_PAGES[key].path.slice(1)}.md`);
const isPageKey = (key: unknown): key is SitePageKey => typeof key === 'string' && Object.prototype.hasOwnProperty.call(SITE_PAGES, key);

export function fieldsOf(page: SitePageContent): SitePageFields {
  return {
    title: page.title, description: page.description, h1: page.h1, intro: page.intro ?? page.subtitle ?? '',
    sections: page.sections.map((s) => ({ heading: s.heading, body: s.body })),
    faq: page.faq.map((f) => ({ q: f.q, a: f.a })),
    related: [...page.related],
    ...(page.home ? { home: homeFieldsOf(page) } : {}),
  };
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : []);

/**
 * The page with the screen's fields put into it, as it would be stored, and
 * what is wrong with it (empty: it may be saved). The checks run on the page
 * read back from the text that would be committed, so what is checked is
 * what is written.
 */
export function applyFields(current: SitePageContent, body: unknown, articleSlugs: ReadonlySet<string>): { page: SitePageContent; problems: string[] } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const sections = rows(input.sections);
  const faq = rows(input.faq);
  const problems: string[] = [];
  if (sections.length !== current.sections.length) problems.push(`عدد الأقسام ثابت (${current.sections.length})، ما ينضاف قسم ولا ينحذف من هنا`);
  if (faq.length !== current.faq.length) problems.push(`عدد الأسئلة ثابت (${current.faq.length})، ما ينضاف سؤال ولا ينحذف من هنا`);
  if (problems.length) return { page: current, problems };

  const merged: SitePageContent = {
    ...current,
    title: text(input.title), description: text(input.description), h1: text(input.h1),
    sections: sections.map((s) => ({ heading: text(s.heading), body: text(s.body) })),
    faq: faq.map((f, i) => ({ ...current.faq[i], q: text(f.q), a: text(f.a) })),
    related: (Array.isArray(input.related) ? input.related : []).map(text).filter(Boolean),
  };
  if (current.home && input.home !== undefined) {
    const applied = applyHomeFields(current, merged.sections, input.home);
    if ('problems' in applied) return { page: current, problems: applied.problems };
    merged.home = applied.home;
    merged.sections = applied.sections;
  }
  // The home page's opening line is its "subtitle"; the other pages' is "intro".
  if (current.intro === undefined && current.subtitle !== undefined) merged.subtitle = text(input.intro);
  else merged.intro = text(input.intro);

  let stored: SitePageContent;
  try {
    stored = parseSitePage(current.file, serializeSitePage(merged));
  } catch (err) {
    return { page: merged, problems: [`النص ما ينحفظ بهذا الشكل: ${(err as Error).message}`] };
  }
  if (stored.sections.length !== merged.sections.length || merged.sections.some((s) => /^##\s/m.test(s.body))) {
    problems.push('نص القسم ما يبدأ فيه سطر بـ «## »: هذا عنوان قسم جديد، وعدد الأقسام ثابت');
  }
  if (!(merged.intro ?? merged.subtitle)) problems.push('المقدمة فاضية');
  if (new Set(merged.related).size !== merged.related.length) problems.push('نفس المقالة مختارة مرتين في المقالات القريبة');
  problems.push(...checkSitePage(stored, articleSlugs).map(problemInArabic));
  return { page: stored, problems };
}

const FIELD_NAMES: Record<string, string> = { title: 'العنوان', description: 'الوصف', h1: 'H1', keyword: 'الكلمة المستهدفة', cta: 'نص الزر' };

/** The build's checks speak to the developer; the screen speaks to the writer. */
export function problemInArabic(problem: string): string {
  let m: RegExpExecArray | null;
  const home = homeProblemInArabic(problem);
  if (home) return home;
  if ((m = /^«(.+)» may not be written on a page$/.exec(problem))) return `عبارة «${m[1]}» ممنوعة في صفحات الموقع، غيّر الصياغة`;
  if ((m = /^missing "(\w+)"$/.exec(problem))) return `خانة ${FIELD_NAMES[m[1]] ?? m[1]} فاضية`;
  if (problem.startsWith('more than one H1')) return 'الصفحة لها H1 واحد فقط: فيه سطر في النص يبدأ بـ «# » أو فيه <h1>';
  if (problem === 'a section without a heading or without text') return 'فيه قسم بدون عنوان أو بدون نص';
  if (problem === 'a question without its text or its answer') return 'فيه سؤال بدون نص أو بدون جواب';
  if ((m = /^related article "(.+)" has no article in content\/blog$/.exec(problem))) return `المقالة القريبة «${m[1]}» ما لها مقالة في المدونة`;
  if ((m = /^"(.+) ريال" is not the approved price \((\d+)\)$/.exec(problem))) return `السعر المكتوب «${m[1]} ريال» غير السعر المعتمد (${m[2]} ريال)`;
  if ((m = /^price (.+) is not the approved price \((\d+)\)$/.exec(problem))) return `السعر ${m[1]} غير السعر المعتمد (${m[2]} ريال)`;
  return problem;
}

// seen-blog-github-token-task.md: a fixed code and an Arabic message, never GitHub's English text.
const githubFailure = (res: any, err: unknown) => respondWithBlogGitHubFailure(res, err, 'site-pages');

/** Reads the page from the branch; answers 400/404/502 itself and returns null when it cannot. */
async function readPage(req: any, res: any): Promise<{ key: SitePageKey; page: SitePageContent; sha: string } | null> {
  const key = req.params.key;
  if (!isPageKey(key)) { res.status(404).json({ error: 'ما فيه صفحة بهذا الاسم' }); return null; }
  try {
    const file = await blogGitHub.getBlogFile(pageFile(key), blogGitHub.SITE_PAGES_DIR);
    return { key, page: parseSitePage(pageFile(key), file.content), sha: file.sha };
  } catch (err) {
    if (err instanceof blogGitHub.BlogGitHubError && err.status === 404) res.status(404).json({ error: 'ملف الصفحة غير موجود في المستودع' });
    else githubFailure(res, err);
    return null;
  }
}

const slugsOnBranch = async () => new Set((await blogGitHub.listBlogFiles()).map((f) => f.name.replace(/\.md$/, '')));

/** GET /api/admin/site-pages: the seven pages; none is added or removed here. */
export async function listSitePages(_req: any, res: any): Promise<void> {
  res.status(200).json({
    pages: (Object.keys(SITE_PAGES) as SitePageKey[]).map((key) => ({ key, ...SITE_PAGES[key] })),
    writesAllowed: blogWritesAllowed(),
  });
}

/** GET /api/admin/site-pages/:key */
export async function getSitePage(req: any, res: any): Promise<void> {
  const read = await readPage(req, res);
  if (!read) return;
  let articles: string[];
  try { articles = [...(await slugsOnBranch())].sort((a, b) => a.localeCompare(b, 'ar')); } catch (err) { githubFailure(res, err); return; }
  const { key, page } = read;
  res.status(200).json({ key, name: SITE_PAGES[key].name, path: page.path, kind: page.kind, keyword: page.keyword, fields: fieldsOf(page), articles });
}

/** PUT /api/admin/site-pages/:key */
export async function saveSitePage(req: any, res: any): Promise<void> {
  if (!blogWritesAllowed()) return refuseBlogWrite(res);
  const read = await readPage(req, res);
  if (!read) return;
  let slugs: Set<string>;
  try { slugs = await slugsOnBranch(); } catch (err) { githubFailure(res, err); return; }
  const { page, problems } = applyFields(read.page, req.body, slugs);
  if (problems.length) { res.status(400).json({ error: problems.join(' · '), problems }); return; }
  try {
    await blogGitHub.updateBlogFile(pageFile(read.key), serializeSitePage(page), read.sha, `feat(site): update ${SITE_PAGES[read.key].name} ${BLOG_PENDING_TAG}`, blogGitHub.SITE_PAGES_DIR);
  } catch (err) { githubFailure(res, err); return; }
  res.status(200).json({ key: read.key });
}

/** One related article, read from the branch for its card; null when it is not there or not yet published. */
async function relatedArticle(slug: string, now: Date): Promise<LoadedArticle | null> {
  try {
    const file = await blogGitHub.getBlogFile(`${slug}.md`);
    const { frontmatter, rawBody } = parseArticleFrontmatter(`${slug}.md`, file.content);
    if (new Date(frontmatter.publishDate).getTime() > now.getTime()) return null;
    return { slug, frontmatter, rawBody, readTimeMinutes: Math.max(2, Math.ceil(rawBody.split(/\s+/).filter(Boolean).length / 180)), canonicalUrl: `${SITE_ORIGIN}/blog/${slug}` };
  } catch {
    return null;
  }
}

/**
 * POST /api/admin/site-pages/:key/preview: the page as the site would show
 * it, through the build's own templates, with what a save would refuse.
 * Read-only: nothing is written.
 */
export async function previewSitePage(req: any, res: any): Promise<void> {
  const read = await readPage(req, res);
  if (!read) return;
  let slugs: Set<string>;
  try { slugs = await slugsOnBranch(); } catch (err) { githubFailure(res, err); return; }
  const { page, problems } = applyFields(read.page, req.body, slugs);
  const published = (await Promise.all(page.related.filter((s) => slugs.has(s)).map((s) => relatedArticle(s, new Date())))).filter((a): a is LoadedArticle => !!a);
  const rendered = await renderedPage(page, published);
  const html = page.kind === 'home' ? homePreviewDocument(rendered) : page.kind === 'waitlist' ? renderWaitlistPage(rendered) : renderLandingPage(rendered);
  res.status(200).json({ html, problems });
}
