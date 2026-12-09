import { describe, test, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadArticles, parseArticleFrontmatter } from './frontmatter';

function writeArticle(dir: string, filename: string, frontmatter: string, body: string) {
  writeFileSync(path.join(dir, filename), `---\n${frontmatter}\n---\n\n${body}`);
}

test('loads slug from filename and computes canonical url', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'how-to.md', 'title: "عنوان"\nmeta_description: "وصف"\ncluster: orders\npublish_date: "2026-11-03"\nrelated: []', 'نص المقالة.');
  const [article] = loadArticles(dir);
  expect(article.slug).toBe('how-to');
  expect(article.canonicalUrl).toBe('https://www.seentech.io/blog/how-to');
  rmSync(dir, { recursive: true });
});

test('read time floors at 2 minutes for a short article', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'short.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-03"\nrelated: []', 'كلمتين بس هنا.');
  const [article] = loadArticles(dir);
  expect(article.readTimeMinutes).toBe(2);
  rmSync(dir, { recursive: true });
});

test('skips README.md instead of treating it as an article', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeFileSync(path.join(dir, 'README.md'), '# not an article, just docs for whoever adds one');
  writeArticle(dir, 'how-to.md', 'title: "عنوان"\nmeta_description: "وصف"\ncluster: orders\npublish_date: "2026-11-03"\nrelated: []', 'نص.');
  const articles = loadArticles(dir);
  expect(articles).toHaveLength(1);
  expect(articles[0].slug).toBe('how-to');
  rmSync(dir, { recursive: true });
});

test('throws with the file name when cluster is not one of the eight fixed slugs', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'bad.md', 'title: "ق"\nmeta_description: "و"\ncluster: not-a-cluster\npublish_date: "2026-11-03"\nrelated: []', 'نص.');
  expect(() => loadArticles(dir)).toThrow(/bad\.md/);
  rmSync(dir, { recursive: true });
});

test('throws with the file name when title is missing', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'bad.md', 'meta_description: "و"\ncluster: orders\npublish_date: "2026-11-03"\nrelated: []', 'نص.');
  expect(() => loadArticles(dir)).toThrow(/bad\.md/);
  rmSync(dir, { recursive: true });
});

test('throws with the file name when meta_description is empty', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'bad.md', 'title: "ق"\nmeta_description: ""\ncluster: orders\npublish_date: "2026-11-03"\nrelated: []', 'نص.');
  expect(() => loadArticles(dir)).toThrow(/bad\.md/);
  rmSync(dir, { recursive: true });
});

test('throws with the file name when publish_date is not a YYYY-MM-DD string', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'bad.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "3 نوفمبر 2026"\nrelated: []', 'نص.');
  expect(() => loadArticles(dir)).toThrow(/bad\.md/);
  rmSync(dir, { recursive: true });
});

test('throws with the file name when related is present but not an array', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'bad.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-03"\nrelated: "not-an-array"', 'نص.');
  expect(() => loadArticles(dir)).toThrow(/bad\.md/);
  rmSync(dir, { recursive: true });
});

test('accepts a full ISO-8601 datetime with a timezone offset for publish_date', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'how-to.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-04T23:25:00+03:00"\nrelated: []', 'نص.');
  // `now` is pinned safely past the fixture's publish_date so this test
  // (about datetime validation/round-tripping, not about the future-date
  // filter added later in this file) doesn't flip pass/fail depending on
  // the wall-clock instant it happens to run at.
  const [article] = loadArticles(dir, new Date('2099-01-01T00:00:00Z'));
  expect(article.frontmatter.publishDate).toBe('2026-11-04T23:25:00+03:00');
  rmSync(dir, { recursive: true });
});

test('still accepts a date-only publish_date (midnight UTC that day)', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'how-to.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-03"\nrelated: []', 'نص.');
  expect(() => loadArticles(dir)).not.toThrow();
  rmSync(dir, { recursive: true });
});

test('still throws with the file name when publish_date is not a parseable date at all', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'bad.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "3 نوفمبر"\nrelated: []', 'نص.');
  expect(() => loadArticles(dir)).toThrow(/bad\.md/);
  rmSync(dir, { recursive: true });
});

test('parseArticleFrontmatter parses the same raw string loadArticles would read from disk', () => {
  const raw = '---\ntitle: "عنوان"\nmeta_description: "وصف"\ncluster: orders\npublish_date: "2026-11-03"\nrelated: []\n---\n\nنص المقالة.';
  const { frontmatter, rawBody } = parseArticleFrontmatter('how-to.md', raw);
  expect(frontmatter.title).toBe('عنوان');
  expect(rawBody).toBe('نص المقالة.');
});

test('parseArticleFrontmatter throws with the filename for an invalid cluster', () => {
  const raw = '---\ntitle: "ق"\nmeta_description: "و"\ncluster: not-a-cluster\npublish_date: "2026-11-03"\nrelated: []\n---\n\nنص.';
  expect(() => parseArticleFrontmatter('bad.md', raw)).toThrow(/bad\.md/);
});

test('an article dated after `now` is excluded from loadArticles entirely', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'future.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-05T00:00:00Z"\nrelated: []', 'نص.');
  const articles = loadArticles(dir, new Date('2026-11-04T12:00:00Z'));
  expect(articles).toHaveLength(0);
  rmSync(dir, { recursive: true });
});

test('an article dated at or before `now` is still included', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  writeArticle(dir, 'due.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-04T11:00:00Z"\nrelated: []', 'نص.');
  const articles = loadArticles(dir, new Date('2026-11-04T12:00:00Z'));
  expect(articles).toHaveLength(1);
  rmSync(dir, { recursive: true });
});

test('a publishDate in a different timezone offset is compared by real instant, not wall-clock digits', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-'));
  // 23:25 +03:00 is 20:25 UTC -- still due at "now" = 20:30 UTC
  writeArticle(dir, 'tz.md', 'title: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-04T23:25:00+03:00"\nrelated: []', 'نص.');
  const articles = loadArticles(dir, new Date('2026-11-04T20:30:00Z'));
  expect(articles).toHaveLength(1);
  rmSync(dir, { recursive: true });
});

// Security audit 2026-11-22 S-07: front matter is YAML only; `---js` is not run.
test('refuses code front matter instead of running it', () => {
  const g = globalThis as Record<string, unknown>;
  delete g.__frontmatterRan;
  const raw = '---js\n{ title: (globalThis.__frontmatterRan = true, "x") }\n---\nbody';
  expect(() => parseArticleFrontmatter('evil.md', raw)).toThrow();
  expect(g.__frontmatterRan).toBeUndefined();
});

// seen-aeo-ai-search-task.md, phase 3: two optional fields in the head.
const HEAD = (extra: string) => `---\ntitle: "عنوان"\nmeta_description: "وصف"\ncluster: orders\npublish_date: "2026-11-03"\n${extra}---\n\nنص.\n`;
const words = (n: number) => Array.from({ length: n }, (_, i) => `كلمة${i}`).join(' ');

test('an article without "answer" and "updated_date" has neither key', () => {
  const { frontmatter } = parseArticleFrontmatter('a.md', HEAD(''));
  expect(frontmatter).toEqual({ title: 'عنوان', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-03', related: [] });
});

test('"answer" and "updated_date" are read when present', () => {
  const { frontmatter } = parseArticleFrontmatter('a.md', HEAD(`answer: "${words(45)}"\nupdated_date: "2026-12-01"\n`));
  expect(frontmatter.answer).toBe(words(45));
  expect(frontmatter.updatedDate).toBe('2026-12-01');
});

test.each([39, 61])('an "answer" of %i words is refused, naming the count (40 to 60 words)', (n) => {
  expect(() => parseArticleFrontmatter('a.md', HEAD(`answer: "${words(n)}"\n`))).toThrow(new RegExp(`a\\.md: "answer" must be 40 to 60 words, got ${n}`));
});

test.each([40, 60])('an "answer" of %i words is accepted', (n) => {
  expect(parseArticleFrontmatter('a.md', HEAD(`answer: "${words(n)}"\n`)).frontmatter.answer).toBe(words(n));
});

test('an "answer" that is not text is refused', () => {
  expect(() => parseArticleFrontmatter('a.md', HEAD('answer: 12\n'))).toThrow(/"answer" must be text/);
});

test('"updated_date" must be a date, and not before the publish date', () => {
  expect(() => parseArticleFrontmatter('a.md', HEAD('updated_date: "أمس"\n'))).toThrow(/"updated_date" must be a YYYY-MM-DD date/);
  expect(() => parseArticleFrontmatter('a.md', HEAD('updated_date: "2026-11-02"\n'))).toThrow(/"updated_date" is before "publish_date"/);
  expect(parseArticleFrontmatter('a.md', HEAD('updated_date: "2026-11-03"\n')).frontmatter.updatedDate).toBe('2026-11-03');
});

// seen-english-urls-task.md: the addresses an article had before are written in its head; its 301s are built from them.
describe('old_slugs', () => {
  const head = (extra: string) => ['---', 'title: عنوان', 'meta_description: وصف', 'cluster: orders', 'publish_date: "2026-11-04"', extra, '---', 'نص'].filter(Boolean).join('\n');

  test('is read as the article\'s old addresses, and is not there when the head has none', () => {
    expect(parseArticleFrontmatter('a.md', head('old_slugs:\n  - عنوان-قديم\n  - 2-سانتي-وين')).frontmatter.oldSlugs).toEqual(['عنوان-قديم', '2-سانتي-وين']);
    expect(parseArticleFrontmatter('a.md', head('')).frontmatter).not.toHaveProperty('oldSlugs');
  });

  test('anything but a list of single parts is refused, with the file\'s name', () => {
    for (const bad of ['old_slugs: عنوان-قديم', 'old_slugs:\n  - /blog/عنوان-قديم', 'old_slugs:\n  - "عنوان قديم"', 'old_slugs:\n  - 12', 'old_slugs:\n  - ""']) {
      expect(() => parseArticleFrontmatter('a.md', head(bad)), bad).toThrow(/a\.md: "old_slugs"/);
    }
  });
});
