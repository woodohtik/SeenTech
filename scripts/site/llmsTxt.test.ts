import { describe, expect, it } from 'vitest';
import { loadArticles } from '../blog/frontmatter';
import { CATEGORIES } from '../blog/categories';
import { SITE_PAGES } from './clusterLinks';
import { buildLlmsTxt, shortAnswerText } from './llmsTxt';
import { loadSitePages } from './pageContent';

// seen-aeo-ai-search-task.md, phase 1 item 2: dist/llms.txt, Markdown, written
// at build time from the same pages and articles the site is built from.
const NOW = new Date('2026-12-07T09:00:00Z');
const pages = loadSitePages('content/pages', 'content/blog');
const articles = loadArticles('content/blog', NOW);
const txt = buildLlmsTxt(pages, articles);
const lines = txt.split('\n');

describe('llms.txt', () => {
  it('opens with the name, who Seen is, and one line saying what it does', () => {
    expect(lines[0]).toBe('# سين');
    // Who Seen is comes first since seen-geo-visibility-task.md (scripts/site/identity.test.ts).
    expect(lines[2]).toMatch(/^> سين \(seentech\.io\) /);
    expect(lines[4]).toBe(pages.find((p) => p.kind === 'home')!.description);
  });

  it("links every page of the site, by its name and description, then the blog", () => {
    const start = lines.indexOf('## صفحات الموقع');
    expect(start).toBeGreaterThan(0);
    const block = lines.slice(start + 2, start + 2 + Object.keys(SITE_PAGES).length + 1);
    expect(block).toEqual([
      ...Object.values(SITE_PAGES).map((p) => `- [${p.kind === 'home' ? 'الرئيسية' : p.name}](https://www.seentech.io${p.path}): ${pages.find((c) => c.path === p.path)!.description}`),
      '- [المدونة](https://www.seentech.io/blog/): مقالات لصاحب محل التفصيل.',
    ]);
  });

  it('lists every published article once, under its category, newest first', () => {
    for (const a of articles) expect(txt.split(`](${a.canonicalUrl})`).length - 1, a.slug).toBe(1);
    for (const c of CATEGORIES) {
      const mine = articles.filter((a) => a.frontmatter.cluster === c.slug).sort((x, y) => y.frontmatter.publishDate.localeCompare(x.frontmatter.publishDate));
      const at = lines.indexOf(`## ${c.label}`);
      if (mine.length === 0) { expect(at, c.slug).toBe(-1); continue; }
      expect(lines.slice(at + 2, at + 2 + mine.length)).toEqual(mine.map((a) => `- [${a.frontmatter.title}](${a.canonicalUrl}): ${a.frontmatter.answer ?? shortAnswerText(a.rawBody) ?? a.frontmatter.metaDescription}`));
    }
  });

  it("an article's line is its «answer», or the body's «الجواب المختصر» without its marks, or its description", () => {
    expect(shortAnswerText('**الجواب المختصر:** سجل [الطلب](/x) **برقمه**\nمن أول يوم.\n\n## قسم\n\nنص.')).toBe('سجل الطلب برقمه من أول يوم.');
    expect(shortAnswerText('مقدمة.\n\n## قسم\n\n**الجواب المختصر:** داخل قسم، مو في المقدمة.')).toBeNull();
    const base = articles[0];
    const line = (a: typeof base) => buildLlmsTxt(pages, [a]).split('\n').find((l) => l.includes(`](${a.canonicalUrl})`))!.split('): ')[1];
    expect(line({ ...base, rawBody: 'نص.', frontmatter: { ...base.frontmatter, answer: undefined } })).toBe(base.frontmatter.metaDescription);
    expect(line({ ...base, rawBody: '**الجواب المختصر:** من الجسم.\n\n## قسم', frontmatter: { ...base.frontmatter, answer: undefined } })).toBe('من الجسم.');
    expect(line({ ...base, rawBody: '**الجواب المختصر:** من الجسم.', frontmatter: { ...base.frontmatter, answer: 'من الرأس.' } })).toBe('من الرأس.');
  });

  it('an article not published yet is not in it', () => {
    const early = new Date('2026-01-01T00:00:00Z');
    const empty = buildLlmsTxt(pages, loadArticles('content/blog', early));
    expect(empty).not.toMatch(/\/blog\/[^)]/);
    for (const c of CATEGORIES) expect(empty).not.toContain(`## ${c.label}`);
  });

  it('is one line per link, with no HTML and nothing the pages may not say', () => {
    expect(txt).not.toMatch(/<[a-z]/i);
    expect(txt).not.toMatch(/معتمد من زاتكا|على مدار الساعة|نسخ احتياطي تلقائي/);
    expect(txt.endsWith('\n')).toBe(true);
  });
});
