import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { buildBlog } from '../build-blog';
import { buildSitePages } from '../build-site-pages';
import { renderSitePages } from './buildPages';
import { SITE_PAGES } from './clusterLinks';
import { renderHomeLanding } from './templates/homePage';

// seen-clothing-direction-task.md, phase 5: the site as it is built from the repository's own
// content, with every article out (the ones dated ahead too, so the curtains article that was
// due on 7 January would be here if it still existed). Seen is for clothing shops now: no page,
// no article, no llms.txt and no sitemap.xml names curtains, upholstery or sofas, in any
// language; and the old promise of a visit in the first three days is gone -- training is
// online, with a visit when the shop needs one.
vi.mock('../blog/ogImage', () => ({ renderOgImagePng: async () => Buffer.from('png') }));

const CURTAINS = /ستائر|تنجيد|كنب|curtain|upholster|sofa/i;
const OLD_PROMISE = /نجيك|أول 3 أيام|ربع ساعة/;
const TRAINING = 'ونزورك إذا احتجت';

let out = '';
/** The home page: Vite writes it into the app's index.html, so it is rendered here as the build renders it. */
let home = '';
const read = (file: string) => readFileSync(path.join(out, file), 'utf8');
function htmlFiles(dir = ''): string[] {
  return readdirSync(path.join(out, dir)).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(path.join(out, file)).isDirectory() ? htmlFiles(file) : name.endsWith('.html') ? [file] : [];
  });
}
const pageHtml = (p: string) => (p === '/' ? home : read(`${p.slice(1)}/index.html`));

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date('2027-06-01T00:00:00Z'), toFake: ['Date'] });
  out = mkdtempSync(path.join(tmpdir(), 'seen-clothing-'));
  await buildBlog('content/blog', out);
  await buildSitePages('content/pages', 'content/blog', out);
  home = renderHomeLanding((await renderSitePages('content/pages', 'content/blog', new Date())).home);
}, 120_000);

afterAll(() => {
  vi.useRealTimers();
  rmSync(out, { recursive: true, force: true });
});

describe('the built site is for clothing shops', () => {
  test('no page or article, nor llms.txt or sitemap.xml, names curtains, upholstery or sofas', () => {
    const files = [...htmlFiles(), 'llms.txt', 'sitemap.xml'];
    expect(files.length).toBeGreaterThan(70);
    for (const file of files) expect(read(file), file).not.toMatch(CURTAINS);
    expect(home).not.toMatch(CURTAINS);
  });

  test('none of them promises the old visit: «نجيك», «أول 3 أيام», «ربع ساعة»', () => {
    for (const file of [...htmlFiles(), 'llms.txt']) expect(read(file), file).not.toMatch(OLD_PROMISE);
    expect(home).not.toMatch(OLD_PROMISE);
  });

  test('every page says how training is: online, and a visit when the shop needs one', () => {
    for (const p of Object.values(SITE_PAGES)) expect(pageHtml(p.path), p.path).toContain('أونلاين');
    for (const key of ['mens', 'womens', 'riyadh', 'jeddah', 'pricing', 'about'] as const) {
      expect(pageHtml(SITE_PAGES[key].path), key).toContain(TRAINING);
    }
    expect(home).toContain(TRAINING);
    expect(read('blog/index.html')).toContain('نوريك سين على طلباتك أونلاين، ونزورك إذا احتجت.');
  });

  test('the price of the first ten shops is on the home page and every page that sells', () => {
    for (const key of ['mens', 'womens', 'riyadh', 'jeddah', 'zatca', 'pricing'] as const) expect(pageHtml(SITE_PAGES[key].path), key).toContain('999');
    expect(home).toContain('999');
  });
});
