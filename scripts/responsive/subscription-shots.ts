/**
 * seen-subscription-page-redesign-task.md, phase 4 -- the subscription page and its pay page, in every state.
 *
 *   npx tsx scripts/responsive/subscription-shots.ts [--only active,trial]
 *
 * The branch's own code on the dev server over the fixture backend (mockBackend.ts): no staging, no account, no
 * real data. Each view at 360, 390, 820, 1366 and 1920: a shot, and a check that nothing scrolls sideways and
 * that the screen has one main button at most. Exit 1 when a check fails.
 * Out: docs/founder/subscription-page/ (outside git).
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Route } from 'playwright';
import { createServer } from 'vite';
import { IDENTITY, installMockBackend, MOCK_ANON_KEY, MOCK_SUPABASE_URL } from './mockBackend.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'docs/founder/subscription-page');
const PORT = 5198;
const BASE = `http://127.0.0.1:${PORT}`;
const WIDTHS = [360, 390, 820, 1366, 1920];
const NOW = new Date('2026-11-23T09:00:00Z');
const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();
const PAGE = '/settings?tab=billing';
const PAY = `${PAGE}&pay=1`;

type View = { key: string; path: string; tenant?: Record<string, unknown>; tables?: Record<string, unknown[]>; transfer?: boolean; all?: boolean };
const receipt = (n: number, start: number, method: string) => ({
  id: `r${n}`, receipt_number: `SUB-0000${n}`, plan_name: 'الخطة الأساسية', amount: 999, original_amount: 999, discount_amount: 0, payment_method: method,
  reference: null, period_start: at(start), period_end: at(start + 365), created_at: at(start),
});
const RECEIPTS = [receipt(18, -83, 'bank_transfer'), receipt(11, -448, 'cash')];
const LOCKED = { subscription_status: 'locked', subscription_end_date: at(-10), locked_at: at(-7), purge_at: at(83) };
const TRIAL = { plan_id: 'free', subscription_status: 'trial', is_trial: true, subscription_end_date: null, created_at: at(-8), trial_ends_at: at(6) };
const VIEWS: View[] = [
  { key: 'active', path: PAGE, all: true },
  { key: 'ending', path: PAGE, tenant: { subscription_end_date: at(14) } },
  { key: 'grace', path: PAGE, tenant: { subscription_end_date: at(-1) } },
  { key: 'review', path: PAGE, tables: { subscription_requests: [{ id: 'q', status: 'pending', plan_id: 'basic', amount: 899, original_amount: 999, discount_amount: 100, created_at: at(-1) }] } },
  { key: 'failed', path: PAGE, tables: { billing_payments: [{ status: 'failed', expires_at: at(0.5) }] } },
  { key: 'locked', path: '/orders', tenant: LOCKED, all: true },
  { key: 'locked-pay', path: '/orders?pay=1', tenant: LOCKED },
  { key: 'trial', path: PAGE, tenant: TRIAL, tables: { saas_subscription_payments: [] }, all: true },
  { key: 'pay-online', path: PAY, all: true },
  { key: 'pay-transfer', path: PAY, transfer: true, all: true },
];
const BANK = { value: { bankName: 'بنك تجريبي', accountHolder: 'سين (بيانات تجريبية)', iban: 'SA0000000000000000000000' } };
const LOOKS = [['ar', 'light'], ['ar', 'dark'], ['en', 'light'], ['en', 'dark'], ['ur', 'light'], ['ur', 'dark']] as const;

const reply = (route: Route, body: unknown, count?: number) => route.fulfill({
  status: 200, contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', ...(count === undefined ? {} : { 'content-range': `*/${count}` }) }, body: JSON.stringify(body),
});

async function shoot(browser: Browser, view: View, lang: 'ar' | 'en' | 'ur', theme: 'light' | 'dark'): Promise<string[]> {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const bad: string[] = [];
  const name = `${view.key}-${lang}-${theme}`;
  try {
    await context.addInitScript(() => { (window as unknown as Record<string, unknown>).__name = (f: unknown) => f; });
    await context.clock.install({ time: NOW });
    await installMockBackend(context, { lang: lang as 'ar', theme });
    // This view's own shop and rows, over the fixtures.
    const rest = `${MOCK_SUPABASE_URL}/rest/v1`;
    const base = (IDENTITY as { tenant: object; staff: object });
    const shop = { ...base.tenant, ...view.tenant };
    await context.route(`${rest}/rpc/get_session_identity*`, (route) => reply(route, { ...IDENTITY, tenant: shop }));
    await context.route(`${rest}/tenants?*`, (route) => reply(route, (route.request().headers().accept || '').includes('vnd.pgrst.object') ? shop : [shop]));
    await context.route(`${rest}/staff?*`, (route) => (route.request().method() === 'HEAD' ? reply(route, '', 3) : route.fallback()));
    await context.route(`${rest}/saas_settings?*`, (route) => (route.request().url().includes('bank') ? reply(route, BANK) : route.fallback()));
    for (const [table, rows] of Object.entries({ saas_subscription_payments: RECEIPTS, billing_payments: [], ...view.tables })) {
      await context.route(`${rest}/${table}?*`, (route) => reply(route, rows));
    }
    await context.route('**/api/billing/**', (route) => reply(route, { online: true }));

    const page = await context.newPage();
    await page.goto(`${BASE}${view.path}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const ready = view.path.includes('pay=1') ? '[data-pay]' : '[data-subscription]';
    await page.locator(ready).waitFor({ timeout: 40_000 });
    if (view.transfer) await page.locator('input[name=pay-method]').last().check();
    await page.evaluate(() => (document as Document & { fonts: { ready: Promise<unknown> } }).fonts.ready);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      await page.waitForTimeout(350);
      const seen = await page.evaluate((sel) => {
        const root = document.querySelector(sel)!;
        const box = root.closest('main') ?? document.body;
        const wide = Array.from(box.querySelectorAll('*')).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && !el.closest('.sr-only') && (r.right > innerWidth + 1 || r.left < -1);
        }).slice(0, 3).map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`);
        const page = root.closest('[class*="max-w-[1040px]"]') ?? root;
        const main = Array.from(page.querySelectorAll('button')).filter((b) => b.classList.contains('bg-brand') && b.getBoundingClientRect().width > 0).length;
        return { sideways: document.documentElement.scrollWidth - innerWidth, wide, main, keys: (page.textContent || '').match(/\b(billing|subscription)\.[a-z_.]+/g) };
      }, ready);
      if (seen.sideways > 1 || seen.wide.length) bad.push(`${name}@${width}: sideways ${seen.sideways} ${seen.wide.join(' | ')}`);
      if (seen.main > 1) bad.push(`${name}@${width}: ${seen.main} main buttons`);
      if (seen.keys) bad.push(`${name}@${width}: untranslated ${seen.keys.join(', ')}`);
      // The app scrolls inside its shell: a window as tall as the content shows all of it.
      const tall = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('*')).filter((el) => el === document.documentElement || el === document.body || /auto|scroll/.test(getComputedStyle(el).overflowY)).map((el) => el.scrollHeight)));
      await page.setViewportSize({ width, height: Math.min(4000, Math.max(844, tall + 160)) });
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, `${name}-${width}.jpg`), type: 'jpeg', quality: 72, fullPage: true });
    }
  } catch (err) {
    bad.push(`${name}: ${String(err).split('\n')[0]}`);
  } finally { await context.close(); }
  return bad;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  process.env.VITE_SUPABASE_URL = MOCK_SUPABASE_URL;
  process.env.VITE_SUPABASE_ANON_KEY = MOCK_ANON_KEY;
  const server = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch();
  // The three languages in both looks for the main views; the other states in Arabic, light.
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
  const jobs = VIEWS.filter((v) => !only || only.includes(v.key)).flatMap((v) => (v.all ? LOOKS : LOOKS.slice(0, 1)).map(([lang, theme]) => ({ v, lang, theme })));
  const bad: string[] = [];
  let next = 0;
  try {
    // The dev server's first load compiles the app: alone, and given its time.
    const warm = await browser.newPage();
    await warm.goto(BASE, { waitUntil: 'load', timeout: 180_000 });
    await warm.close();
    await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) { const j = jobs[next++]; bad.push(...await shoot(browser, j.v, j.lang, j.theme)); } }));
  } finally { await browser.close(); await server.close(); }
  console.log(`${jobs.length} views at ${WIDTHS.length} widths, ${bad.length} problems`);
  for (const b of bad) console.log(`- ${b}`);
  process.exit(bad.length ? 1 : 0);
}

void main();
