import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { getCategory } from './categories';
import { SITE_ORIGIN } from './siteOrigin';
import { ANSWER_WORDS, countWords } from './answerRule';

export { ANSWER_WORDS };

export interface ArticleFrontmatter {
  title: string;
  metaDescription: string;
  cluster: string;
  publishDate: string;
  related: string[];
  /** seen-aeo-ai-search-task.md, phase 3: the direct answer under the H1, and the day the text last changed. */
  answer?: string;
  updatedDate?: string;
  /** seen-english-urls-task.md: the addresses this article had before; each answers 301 to it (scripts/site/redirects.ts). */
  oldSlugs?: string[];
}

export interface LoadedArticle {
  slug: string;
  frontmatter: ArticleFrontmatter;
  rawBody: string;
  readTimeMinutes: number;
  canonicalUrl: string;
}

const WORDS_PER_MINUTE = 180;
const MIN_READ_TIME_MINUTES = 2;

// Missing/malformed fields here were previously silently absorbed as
// `undefined`/malformed values, corrupting rendered pages downstream
// (e.g. an article titled literally "undefined") instead of failing the
// build with a clear, file-named error.
const PUBLISH_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/;

const present = (v: unknown) => v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '');

const refuseCode = () => { throw new Error('front matter must be YAML; code front matter is not accepted'); };
const NO_CODE_ENGINES = { js: refuseCode, javascript: refuseCode, coffee: refuseCode, coffeescript: refuseCode };

export function validateFrontmatter(filename: string, data: Record<string, unknown>): void {
  if (typeof data.title !== 'string' || !data.title.trim()) {
    throw new Error(`${filename}: missing or empty "title" in frontmatter`);
  }
  if (typeof data.meta_description !== 'string' || !data.meta_description.trim()) {
    throw new Error(`${filename}: missing or empty "meta_description" in frontmatter`);
  }
  if (
    typeof data.publish_date !== 'string' ||
    !PUBLISH_DATE_PATTERN.test(data.publish_date) ||
    Number.isNaN(Date.parse(data.publish_date))
  ) {
    throw new Error(`${filename}: "publish_date" must be a YYYY-MM-DD date string or a full ISO-8601 datetime, got ${JSON.stringify(data.publish_date)}`);
  }
  if (data.related !== undefined && !Array.isArray(data.related)) {
    throw new Error(`${filename}: "related" must be an array of slugs when present`);
  }
  if (present(data.old_slugs) && !(Array.isArray(data.old_slugs) && data.old_slugs.every(s => typeof s === 'string' && s !== '' && !/[/\\\s]/.test(s)))) {
    throw new Error(`${filename}: "old_slugs" must be a list of the article's old addresses, each one part with no slash`);
  }
  // seen-aeo-ai-search-task.md, phase 3: both optional; absent, null or empty is "not there".
  if (present(data.answer)) {
    if (typeof data.answer !== 'string') throw new Error(`${filename}: "answer" must be text`);
    const count = countWords(data.answer);
    if (count < ANSWER_WORDS.min || count > ANSWER_WORDS.max) {
      throw new Error(`${filename}: "answer" must be ${ANSWER_WORDS.min} to ${ANSWER_WORDS.max} words, got ${count}`);
    }
  }
  if (present(data.updated_date)) {
    if (typeof data.updated_date !== 'string' || !PUBLISH_DATE_PATTERN.test(data.updated_date) || Number.isNaN(Date.parse(data.updated_date))) {
      throw new Error(`${filename}: "updated_date" must be a YYYY-MM-DD date string or a full ISO-8601 datetime, got ${JSON.stringify(data.updated_date)}`);
    }
    if (Date.parse(data.updated_date) < Date.parse(data.publish_date)) throw new Error(`${filename}: "updated_date" is before "publish_date"`);
  }
}

export function parseArticleFrontmatter(filename: string, raw: string): { frontmatter: ArticleFrontmatter; rawBody: string } {
  // Security audit 2026-11-22 S-07: gray-matter runs `---js` front matter
  // as code by default. Front matter here is YAML only; any other engine
  // is refused rather than executed.
  const { data, content } = matter(raw, { engines: NO_CODE_ENGINES });

  const cluster = data.cluster as string;
  if (!getCategory(cluster)) {
    throw new Error(`${filename}: invalid cluster "${cluster}" — must be one of the eight fixed category slugs`);
  }
  validateFrontmatter(filename, data);

  return {
    frontmatter: {
      title: data.title as string,
      metaDescription: data.meta_description as string,
      cluster,
      publishDate: data.publish_date as string,
      related: (data.related as string[]) ?? [],
      ...(present(data.answer) ? { answer: (data.answer as string).trim() } : {}),
      ...(present(data.updated_date) ? { updatedDate: data.updated_date as string } : {}),
      ...(present(data.old_slugs) ? { oldSlugs: data.old_slugs as string[] } : {}),
    },
    rawBody: content.trim(),
  };
}

export function loadArticles(contentDir: string, now: Date = new Date()): LoadedArticle[] {
  const filenames = readdirSync(contentDir).filter(f => f.endsWith('.md') && f.toLowerCase() !== 'readme.md');

  const articles = filenames.map(filename => {
    const filePath = path.join(contentDir, filename);
    const raw = readFileSync(filePath, 'utf8');
    const { frontmatter, rawBody } = parseArticleFrontmatter(filename, raw);

    const slug = filename.replace(/\.md$/, '');
    const readTimeMinutes = Math.max(MIN_READ_TIME_MINUTES, Math.ceil(countWords(rawBody) / WORDS_PER_MINUTE));

    return {
      slug,
      frontmatter,
      rawBody,
      readTimeMinutes,
      canonicalUrl: `${SITE_ORIGIN}/blog/${slug}`,
    };
  });

  return articles.filter(a => new Date(a.frontmatter.publishDate).getTime() <= now.getTime());
}
