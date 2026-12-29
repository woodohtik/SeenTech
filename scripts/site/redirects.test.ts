import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { withRedirects } from '../build-redirects';
import { SITE_PAGES } from './clusterLinks';
import { articleAddresses, loadRedirectTable, otherSpellings, readUrlMap, redirectTable, vercelRedirects, writtenForms } from './redirects';

// seen-english-urls-task.md, phases 1, 2 and 4: the site's addresses are English, and every Arabic
// address it had answers 301 to the new one in one step -- as text and encoded, with a slash at
// its end and without.
const map = readUrlMap();
const articles = articleAddresses('content/blog');
const table = loadRedirectTable();
const redirects = vercelRedirects(table);

/**
 * A source as Vercel compiles it (path-to-regexp, strict and case-sensitive, the whole path): the
 * sources here have one shape -- literal parts, a group of the written forms, and "(/?)".
 */
function compiled(source: string): RegExp {
  const shape = /^((?:\/blog(?:\/category)?)?)\/\(([^()]+)\)\(\/\?\)$/.exec(source);
  if (!shape) throw new Error(`a source of another shape: ${source}`);
  return new RegExp(`^${shape[1].replace(/\//g, '\\/')}(?:\\/(${shape[2]}))(?:(\\/?))$`);
}
const patterns = redirects.map((r) => ({ ...r, pattern: compiled(r.source) }));
const answers = (requestPath: string) => patterns.filter((r) => r.pattern.test(requestPath)).map((r) => r.destination);
const encoded = (address: string) => address.split('/').map(encodeURIComponent).join('/');

// seen-clothing-direction-task.md, phase 2: curtains and upholstery leave the site. Their page goes home and their
// ten articles (never published) and their category go to the blog, each in one 301 -- the old Arabic addresses too.
const CURTAIN_ARTICLES = [
  'arabic-majlis-order-stages', 'curtain-measurement-fields-on-site', 'curtain-order-stages', 'curtains-before-ramadan-season',
  'curtains-upholstery-shop-management-guide', 'dont-measure-curtains-from-photos', 'linking-fabric-samples-to-orders',
  'recording-sofa-upholstery-orders', 'scheduling-installation-appointments', 'upholstery-curtain-shops-saudi-2026-data',
];
const REMOVED = new Set(['/curtains-upholstery-software', '/blog/category/curtains', ...CURTAIN_ARTICLES.map((s) => `/blog/${s}`)]);

describe('the address table (content/url-map.json)', () => {
  test('the eight pages have the addresses the founder settled', () => {
    expect(map.filter((row) => !row.old.startsWith('/blog/') && !REMOVED.has(row.old))).toEqual([
      { old: '/برنامج-محل-خياطة-رجالي', new: '/mens-tailoring-software' },
      { old: '/فاتورة-زاتكا-لمحل-الخياطة', new: '/zatca-e-invoicing' },
      { old: '/برنامج-خياط-الرياض', new: '/tailoring-software-riyadh' },
      { old: '/برنامج-خياط-جدة', new: '/tailoring-software-jeddah' },
      { old: '/نظام-مشغل-نسائي', new: '/womens-tailoring-software' },
      // seen-clothing-direction-task.md: the curtains page is gone, its old address goes home in one step.
      { old: '/برنامج-ستائر-وتنجيد', new: '/' },
      { old: '/الأسعار', new: '/pricing' },
      { old: '/عن-سين', new: '/about' },
    ]);
    // The ready-made page was born with its English address: it has no old one (seen-ready-made-vertical-task.md).
    expect(new Set(Object.values(SITE_PAGES).map((p) => p.path))).toEqual(new Set(['/', SITE_PAGES.readyMade.path, ...map.filter((row) => !row.old.startsWith('/blog/') && !REMOVED.has(row.old)).map((row) => row.new)]));
  });

  // An article written after the move has an English address from its first day: no row and no old address.
  const moved = articles.filter((a) => a.oldSlugs.length > 0);

  test('the articles that moved are in it (sixty since the ten curtain ones went), once, and every new address is a page or an article of today', () => {
    expect(moved.length).toBeGreaterThanOrEqual(60);
    const live = new Set(['/blog/', ...Object.values(SITE_PAGES).map((p) => p.path), ...articles.map((a) => `/blog/${a.slug}`)]);
    for (const row of map) expect(live.has(row.new), `${row.old} -> ${row.new}`).toBe(true);
    for (const article of moved) expect(map.some((row) => row.new === `/blog/${article.slug}`), article.slug).toBe(true);
    expect(new Set(map.map((row) => row.old)).size).toBe(map.length);
  });

  test('an article\'s own "old_slugs" and the table say the same thing', () => {
    for (const article of articles) {
      const inMap = map.filter((row) => row.new === `/blog/${article.slug}`).map((row) => row.old).sort();
      expect(article.oldSlugs.map((old) => `/blog/${old}`).sort(), article.slug).toEqual(inMap);
    }
  });
});

describe('curtains and upholstery are gone, their addresses lead on in one step', () => {
  test('the page goes home; its old Arabic address too, not through the English one', () => {
    expect(answers('/curtains-upholstery-software')).toEqual(['/']);
    expect(answers('/curtains-upholstery-software/')).toEqual(['/']);
    expect(answers(encoded('/برنامج-ستائر-وتنجيد'))).toEqual(['/']);
    expect(Object.values(SITE_PAGES).map((p) => p.path)).not.toContain('/curtains-upholstery-software');
  });

  test('the ten articles and their category go to the blog; their old Arabic addresses too', () => {
    for (const slug of CURTAIN_ARTICLES) {
      expect(articles.some((a) => a.slug === slug), `${slug} is deleted`).toBe(false);
      expect(answers(`/blog/${slug}`), slug).toEqual(['/blog/']);
    }
    expect(answers('/blog/category/curtains')).toEqual(['/blog/']);
    expect(map.filter((row) => /ستائر|ستارة|ستاره|تنجيد|كنب|مجالس/.test(row.old)).every((row) => row.new === '/blog/' || row.new === '/'), 'no old curtain address leads to a page that is gone').toBe(true);
    expect(map.some((row) => row.new.includes('curtain') || row.new.includes('upholster'))).toBe(false);
  });
});

describe('the content after the move', () => {
  test('every article and page file has an English name: 3 to 6 words for the articles that moved', () => {
    for (const { slug } of articles) expect(slug, slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    for (const row of map.filter((r) => r.new.startsWith('/blog/') && r.new !== '/blog/')) {
      const words = row.new.slice('/blog/'.length).split('-').length;
      expect(words, row.new).toBeGreaterThanOrEqual(3);
      expect(words, row.new).toBeLessThanOrEqual(6);
    }
    expect(new Set(articles.map((a) => a.slug)).size).toBe(articles.length);
    for (const file of readdirSync('content/pages')) expect(file, file).toMatch(/^[a-z0-9.-]+$/);
  });

  test('every "related" names an article that is there, never the article itself, never twice', () => {
    const slugs = new Set(articles.map((a) => a.slug));
    for (const article of articles) {
      for (const related of article.related) expect(slugs.has(related), `${article.slug} -> ${related}`).toBe(true);
      expect(article.related, article.slug).not.toContain(article.slug);
      expect(new Set(article.related).size, article.slug).toBe(article.related.length);
    }
  });

  test('no text links to an Arabic address', () => {
    const files = [...readdirSync('content/blog').map((f) => `content/blog/${f}`), ...readdirSync('content/pages').map((f) => `content/pages/${f}`)].filter((f) => f.endsWith('.md'));
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text.match(/\]\(\/[^)]*[\u0080-\uFFFF][^)]*\)/g) ?? [], file).toEqual([]);
      expect(text.match(/(?:href=|link: |path: )"\/[^"]*[\u0080-\uFFFF][^"]*"/g) ?? [], file).toEqual([]);
    }
  });
});

describe('the other spellings of a page\'s address', () => {
  test('with no hamza, with «ه» for «ة», with no «ال», and together', () => {
    expect(otherSpellings('/الأسعار').sort()).toEqual(['/أسعار', '/اسعار', '/الاسعار'].sort());
    expect(otherSpellings('/برنامج-خياط-جدة')).toEqual(['/برنامج-خياط-جده']);
    expect(otherSpellings('/برنامج-خياط-الرياض')).toEqual(['/برنامج-خياط-رياض']);
    expect(otherSpellings('/فاتورة-زاتكا-لمحل-الخياطة').sort()).toEqual(['/فاتوره-زاتكا-لمحل-الخياطه', '/فاتورة-زاتكا-لمحل-خياطة', '/فاتوره-زاتكا-لمحل-خياطه'].sort());
    expect(otherSpellings('/عن-سين')).toEqual([]);
  });

  test('each leads to the page, in the table and on Vercel', () => {
    for (const [spelled, to] of [['/الاسعار', '/pricing'], ['/اسعار', '/pricing'], ['/أسعار', '/pricing'], ['/برنامج-خياط-جده', '/tailoring-software-jeddah'], ['/برنامج-محل-خياطه-رجالي', '/mens-tailoring-software']]) {
      expect(table.get(spelled), spelled).toBe(to);
      expect(answers(encoded(spelled)), spelled).toEqual([to]);
    }
  });
});

describe('the table refuses what would break a link', () => {
  test('an old address that would lead to two places', () => {
    expect(() => redirectTable([{ old: '/قديم', new: '/a' }, { old: '/قديم', new: '/b' }], [])).toThrow(/two addresses/);
    expect(() => redirectTable([{ old: '/blog/قديم', new: '/blog/a' }], [{ slug: 'b', oldSlugs: ['قديم'] }])).toThrow(/two addresses/);
  });
  test('two steps: an old address that leads to another old address', () => {
    expect(() => redirectTable([{ old: '/قديم', new: '/middle' }, { old: '/middle', new: '/last' }], [])).toThrow(/two steps/);
  });
  test('a new address that is not English, and an old one that could not be matched safely', () => {
    expect(() => redirectTable([{ old: '/قديم', new: '/جديد' }], [])).toThrow(/not an English address/);
    expect(() => redirectTable([{ old: '/a(b|c)', new: '/a' }], [])).toThrow(/table can turn/);
    expect(() => redirectTable([{ old: '/x/y/قديم', new: '/a' }], [])).toThrow(/table can turn/);
  });
  test('the same old address written twice for the same place is one row', () => {
    expect(redirectTable([{ old: '/blog/قديم', new: '/blog/a' }], [{ slug: 'a', oldSlugs: ['قديم'] }]).size).toBe(1);
  });
});

describe('vercel.json', () => {
  test('holds exactly the redirects the table gives (npm run redirects), and nothing else changed', () => {
    const now = readFileSync('vercel.json', 'utf8').replace(/\r\n/g, '\n');
    expect(withRedirects(now, redirects)).toBe(now);
    expect(JSON.parse(now).redirects).toHaveLength(table.size);
  });

  test('every redirect is a 301 to an English address, and within what Vercel takes', () => {
    expect(redirects.length).toBeLessThan(1024);
    for (const r of redirects) {
      expect(r.statusCode).toBe(301);
      expect(r).not.toHaveProperty('permanent');
      expect(r.destination).toMatch(/^(?:(\/[a-z0-9-]+)+|\/|\/blog\/)$/);
      expect(r.source.length, r.source).toBeLessThan(4096);
    }
  });

  test('every old address answers once, in every form a request brings it', () => {
    expect(table.size).toBeGreaterThanOrEqual(89);
    for (const [old, to] of table) {
      const upper = encoded(old);
      const lower = upper.replace(/%[0-9A-F]{2}/g, (hex) => hex.toLowerCase());
      for (const form of [old, upper, lower, encoded(old.normalize('NFD'))]) {
        expect(answers(form), form).toEqual([to]);
        expect(answers(`${form}/`), `${form}/`).toEqual([to]);
      }
    }
  });

  test('one step: no new address is turned again, and nothing else is caught', () => {
    for (const r of redirects) {
      expect(answers(r.destination), r.destination).toEqual([]);
      expect(answers(`${r.destination}/`), r.destination).toEqual([]);
    }
    for (const other of ['/', '/blog', '/blog/', '/blog/category/orders', '/login', '/الأسعار/x', '/x/الأسعار', '/الأسعارx', '/blog/الأسعار', '/privacy']) {
      expect(answers(encoded(other)), other).toEqual([]);
    }
  });

  test('a part is written as text and encoded, both cases; a composed letter also decomposed', () => {
    expect(writtenForms('عن')).toEqual(['عن', '%D8%B9%D9%86', '%d8%b9%d9%86']);
    expect(writtenForms('أ')).toHaveLength(6);
    expect(writtenForms('about')).toEqual(['about']);
  });
});
