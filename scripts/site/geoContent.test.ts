import { describe, expect, it } from 'vitest';
import { loadArticles } from '../blog/frontmatter';
import { SITE_PAGES } from './clusterLinks';
import { shortAnswerText } from './llmsTxt';
import { loadSitePages } from './pageContent';
import { SITE_PRICE_SAR } from './sitePrice';

// seen-geo-visibility-task.md, phase 2: the questions a shop owner asks a search
// engine or an AI assistant («أفضل برنامج لمحل خياطة في السعودية») are answered
// in the site's own words, and what the comparison says of Seen is what the
// pricing page says. No new article: the two that answer them were there.
const NOW = new Date('2026-12-09T09:00:00Z');
const SEARCHED = 'أفضل برنامج لمحل خياطة';
const COMPARE = 'tailoring-software-saudi-2026-comparison';
const CHOOSE = 'choosing-tailoring-software-12-questions';
const articles = loadArticles('content/blog', NOW);
const pages = loadSitePages('content/pages', 'content/blog');
const page = (key: keyof typeof SITE_PAGES) => pages.find((p) => p.path === SITE_PAGES[key].path)!;

describe('the comparison of the tailoring programs', () => {
  const article = articles.find((a) => a.slug === COMPARE)!;
  const seenRow = article.rawBody.split('\n').find((l) => l.startsWith('| منصة سين |'))!;

  it('its title and its short answer open with the words people search by', () => {
    expect(article.frontmatter.title.startsWith(`${SEARCHED} في السعودية`)).toBe(true);
    expect(shortAnswerText(article.rawBody)!.startsWith(`${SEARCHED} في السعودية`)).toBe(true);
    expect(article.frontmatter.metaDescription.startsWith(`${SEARCHED} في السعودية`)).toBe(true);
    // It stays a comparison that ranks nobody.
    expect(article.frontmatter.title).toContain('مقارنة محايدة');
    expect(shortAnswerText(article.rawBody)).toContain('ما فيه واحد أفضل لكل المحلات');
  });

  it('Seen\'s row is the pricing page\'s: the price, the 14 days, and who it is for today', () => {
    const [, , forWhom, price, trial] = seenRow.split('|').map((c) => c.trim());
    expect(price).toContain(`${SITE_PRICE_SAR} ريال بالسنة`);
    expect(page('pricing').intro).toContain(`${SITE_PRICE_SAR} ريال بالسنة`);
    expect(trial).toContain('14 يوم');
    expect(page('pricing').intro).toContain('14 يوم');
    // seen-clothing-direction-task.md, phase 2: clothing shops, made to measure and ready-made, with no curtains.
    expect(forWhom.startsWith('محلات الملابس، تفصيل وجاهز')).toBe(true);
    expect(article.rawBody).not.toMatch(/ستائر|تنجيد|مفروشات/);
    // What the row said before: no price, and three kinds of shops as if all three were open.
    expect(article.rawBody).not.toMatch(/ما ينشر|ثلاث أنواع محلات/);
  });

  it('the date Seen\'s price was checked is written, and the other providers keep theirs', () => {
    expect(article.rawBody).toContain('[صفحة أسعار سين، تاريخ التحقق 9 ديسمبر 2026](/pricing)');
    expect(article.rawBody.match(/تاريخ التحقق 28 أكتوبر 2026/g)).toHaveLength(4);
    expect(article.frontmatter.updatedDate).toBe('2026-12-26');
    // The others' rows are as they were checked.
    for (const row of ['| سمو | محلات ومشاغل الخياطة والتفصيل، رجالي ونسائي | باقتين: 699 و999 ريال | 14 يوم |', '| خياط | محلات الثوب السعودي | 139 ريال شهريا للباقة الاحترافية، وكل فرع إضافي 79 ريال شهريا | 14 يوم |']) {
      expect(article.rawBody).toContain(row);
    }
  });

  it('the two articles are out and in the blog\'s list (the sitemap and llms.txt are built from it)', () => {
    for (const slug of [COMPARE, CHOOSE]) expect(articles.map((a) => a.slug), slug).toContain(slug);
    // «كيف تختار برنامج» names no other provider, and links none («الياقة» is a collar, not a program).
    expect(articles.find((a) => a.slug === CHOOSE)!.rawBody).not.toMatch(/sumuoo|yaqa\.app|thyab\.co|khayyat\.app|سمو، وياقة|برنامج (?:سمو|ياقة|ثياب|خياط)(?:[\s،.]|$)/m);
  });
});

describe('the pricing page and the men\'s page', () => {
  it.each(['pricing', 'mens'] as const)('%s links both articles by their English addresses, in its text', (key) => {
    const text = page(key).sections.map((s) => s.body).join('\n');
    expect(text).toContain(`](/blog/${COMPARE})`);
    expect(text).toContain(`](/blog/${CHOOSE})`);
  });
});

describe('«لمن سين»: the searched question on the four pages', () => {
  const asked: Array<[keyof typeof SITE_PAGES, string]> = [
    ['mens', `ايش ${SEARCHED} رجالي؟`],
    ['womens', 'ايش أفضل برنامج لمشغل نسائي للخياطة؟'],
    ['riyadh', `ايش ${SEARCHED} في الرياض؟`],
    ['jeddah', `ايش ${SEARCHED} في جدة؟`],
  ];

  it.each(asked)('%s asks «%s» and answers who Seen fits and who it does not', (key, question) => {
    const item = page(key).faq.find((f) => f.q === question)!;
    expect(item, question).toBeDefined();
    expect(item.a).toMatch(/يناسب|تناسب/);
    expect(item.a).toMatch(/وما يناسب|وما تناسب/);
    // No promise of being the best, and no other provider's name.
    expect(item.a).not.toMatch(/سين أفضل|الأفضل في|سمو|ياقة/);
  });

  // seen-clothing-direction-task.md, phase 3: the women's version is open now, so its answer no longer asks to wait.
  it('the women\'s answer sells the version that is open, with no waiting', () => {
    const a = page('womens').faq.find((f) => f.q === asked[1][1])!.a;
    expect(a).toContain('عبايات وفساتين');
    expect(a).not.toMatch(/عدد محدود|ينتظر|نجرّبها/);
  });
});
