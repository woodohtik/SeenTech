/**
 * seen-mobile-first-task.md, phases 0 and 6 -- the phone's numbers, before and after.
 *
 *   npx tsx scripts/responsive/mobile-shots.ts --label before
 *   npx tsx scripts/responsive/mobile-shots.ts --label after --compare before
 *
 * The same tool as docs/responsive (the branch's own code on the dev server, the fixture backend in
 * mockBackend.ts: no staging, no account, no real data), for 22 screens as the owner, the cashier and
 * the tailor:
 *   - at 390x844 a shot of the first screen, and the five numbers of the task's table (mobileMetrics);
 *   - the tablet (the decision of 15 December): 768x1024 and 820x1180 upright, the phone's shell with the
 *     cards in two columns; 1024x768 and 1180x820 on its side, the desktop's shell with no sideways scroll.
 *     A shot each, and the columns and the sideways scroll (--widths picks the sizes);
 *   - at 1280x900 a shot, which --compare holds against the same shot of another label: the
 *     desktop must not change (acceptance: «سطح المكتب ما تغيّر»).
 *
 * Out: docs/responsive/mobile-2026-12/<label>/390/*.jpg and metrics-<label>.md (committed);
 * the tablet and 1280 shots and the raw numbers in .responsive-out/mobile/<label>/ (not committed).
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import sharp from 'sharp';
import { createServer } from 'vite';
import { installMockBackend, MOCK_ANON_KEY, MOCK_SUPABASE_URL, type MockRole } from './mockBackend.ts';
import { mobileMetrics, type MobileMetrics } from './mobileMetrics.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const PORT = 5197;
const BASE = `http://127.0.0.1:${PORT}`;
const NOW = new Date('2026-11-23T09:00:00Z');
/** Each size's window: the phone, two tablets upright, the same on their side, the desktop. */
const VIEW: Record<number, { width: number; height: number }> = {
  390: { width: 390, height: 844 }, 768: { width: 768, height: 1024 }, 820: { width: 820, height: 1180 },
  1024: { width: 1024, height: 768 }, 1180: { width: 1180, height: 820 }, 1280: { width: 1280, height: 900 },
};
const TABLETS = [768, 820, 1024, 1180];
/** What a row of data is called on screen: the fixture's names (mockBackend.ts). */
const DATA_NAMES = ['أبو عبدالله', 'محمد العتيبي', 'سعد القحطاني', 'فهد الدوسري', 'خالد الحربي', 'عبدالرحمن الشهري', 'ناصر المطيري', 'تركي الغامدي',
  'قماش ياباني أبيض', 'قماش كوري سكري', 'أزرار صدف', 'كبك فضي', 'قماش إنجليزي رمادي', 'ياقات جاهزة', 'مؤسسة الأقمشة الحديثة', 'ياسر الخياط', 'ماجد الكاشير'];

type Screen = { role: MockRole; key: string; path: string; list?: boolean };
export const SCREENS: Screen[] = [
  { role: 'owner', key: 'dashboard', path: '/dashboard' },
  { role: 'owner', key: 'start', path: '/start' },
  { role: 'owner', key: 'orders', path: '/orders', list: true },
  { role: 'owner', key: 'order-new', path: '/orders/new' },
  { role: 'owner', key: 'customers', path: '/customers', list: true },
  { role: 'owner', key: 'customer-new', path: '/customers/new' },
  { role: 'owner', key: 'customer-edit', path: '/customers/00000000-0000-4000-8000-000000000100/edit' },
  { role: 'owner', key: 'inventory', path: '/inventory', list: true },
  { role: 'owner', key: 'sales', path: '/sales' },
  { role: 'owner', key: 'reports', path: '/reports' },
  { role: 'owner', key: 'settings', path: '/settings' },
  { role: 'owner', key: 'staff', path: '/settings?tab=staff', list: true },
  { role: 'owner', key: 'suppliers', path: '/suppliers', list: true },
  { role: 'owner', key: 'purchase-orders', path: '/suppliers?tab=purchase_orders', list: true },
  { role: 'owner', key: 'referral', path: '/referral' },
  { role: 'cashier', key: 'orders', path: '/orders', list: true },
  { role: 'cashier', key: 'sales', path: '/sales' },
  { role: 'cashier', key: 'customers', path: '/customers', list: true },
  { role: 'cashier', key: 'inventory', path: '/inventory', list: true },
  { role: 'cashier', key: 'order-new', path: '/orders/new' },
  { role: 'tailor', key: 'my-work', path: '/my-work', list: true },
  { role: 'tailor', key: 'orders', path: '/orders', list: true },
];

/** A stuck page (it happened once, to the tailor) fails its own screen, not the run. */
const within = <T,>(ms: number, what: string, p: Promise<T>) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(`${what}: over ${ms / 1000}s`)), ms))]);
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };

async function settle(page: Page) {
  await page.waitForFunction(() => !!document.querySelector('main'), undefined, { timeout: 30_000 });
  await page.waitForFunction(() => !Array.from(document.querySelectorAll('main .animate-pulse')).some((el) => el.getBoundingClientRect().height > 120), undefined, { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready);
  let last = -1;
  let same = 0;
  for (let i = 0; i < 40 && same < 3; i++) {
    const length = await page.evaluate(() => (document.querySelector('main')?.textContent || '').length);
    same = length === last && length > 0 ? same + 1 : 0;
    last = length;
    await page.waitForTimeout(250);
  }
}

async function contextFor(browser: Awaited<ReturnType<typeof chromium.launch>>, role: MockRole, width: number) {
  const touch = width < 1280;
  const context = await browser.newContext({
    viewport: VIEW[width], hasTouch: touch, isMobile: touch, deviceScaleFactor: width === 390 ? 2 : 1,
    serviceWorkers: 'block', locale: 'ar-SA', reducedMotion: 'reduce',
  });
  await context.addInitScript(() => { (window as unknown as Record<string, unknown>).__name = (f: unknown) => f; });
  await context.addInitScript((startAt: number) => {
    const RealDate = Date;
    const origin = performance.now();
    const now = () => startAt + Math.round(performance.now() - origin);
    class FixedDate extends RealDate {
      constructor(...a: unknown[]) { if (a.length === 0) super(now()); else super(...(a as [number])); }
      static now() { return now(); }
    }
    (window as unknown as { Date: unknown }).Date = FixedDate;
  }, NOW.getTime());
  await installMockBackend(context, { lang: 'ar', role });
  return context;
}

type Row = Screen & { metrics?: MobileMetrics; error?: string; tablet?: Record<number, MobileMetrics | string> };

async function main() {
  const label = arg('label') || 'run';
  const compare = arg('compare');
  const only = arg('screens')?.split(',');
  const widths = (arg('widths') ?? '390,768,820,1024,1180,1280').split(',').map(Number);
  const outDir = path.join(ROOT, 'docs/responsive/mobile-2026-12', label);
  const rawDir = path.join(ROOT, '.responsive-out/mobile', label);
  for (const d of [outDir, rawDir]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
  mkdirSync(path.join(outDir, '390'), { recursive: true });
  for (const w of [1280, ...TABLETS]) mkdirSync(path.join(rawDir, String(w)), { recursive: true });

  process.env.VITE_SUPABASE_URL = MOCK_SUPABASE_URL;
  process.env.VITE_SUPABASE_ANON_KEY = MOCK_ANON_KEY;
  const server = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch();
  const rows: Row[] = [];
  const screens = SCREENS.filter((s) => !only || only.includes(`${s.role}-${s.key}`) || only.includes(s.key));
  try {
    for (const role of ['owner', 'cashier', 'tailor'] as const) {
      const mine = screens.filter((s) => s.role === role);
      if (!mine.length) continue;
      for (const width of widths) {
        const context = await contextFor(browser, role, width);
        const page = await context.newPage();
        try {
          await within(200_000, 'first load', page.goto(`${BASE}${mine[0].path}`, { waitUntil: 'domcontentloaded', timeout: 180_000 }));
          for (const screen of mine) {
            const name = `${role}-${screen.key}`;
            const row: Row = rows.find((r) => r.role === role && r.key === screen.key) ?? { ...screen };
            if (!rows.includes(row)) rows.push(row);
            const tablet = TABLETS.includes(width) ? (row.tablet ??= {}) : null;
            try {
              await within(90_000, name, (async () => {
              await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, '/403');
              await page.waitForTimeout(150);
              await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, screen.path);
              await settle(page);
              await page.evaluate(() => window.scrollTo(0, 0));
              if (width === 390) {
                row.metrics = await page.evaluate(mobileMetrics, { names: DATA_NAMES });
                await page.screenshot({ path: path.join(outDir, '390', `${name}.jpg`), type: 'jpeg', quality: 70 });
              } else if (tablet) {
                tablet[width] = await page.evaluate(mobileMetrics, { names: DATA_NAMES });
                await page.screenshot({ path: path.join(rawDir, String(width), `${name}.jpg`), type: 'jpeg', quality: 70 });
              } else {
                await page.screenshot({ path: path.join(rawDir, '1280', `${name}.png`) });
              }
              })());
            } catch (err) {
              const error = String(err).split('\n')[0].slice(0, 160);
              if (tablet) tablet[width] = error; else row.error = error;
            }
            console.log(`${width} ${name} ${(tablet && typeof tablet[width] === 'string' ? tablet[width] : row.error) ?? 'ok'}`);
          }
        } catch (err) {
          console.log(`${width} ${role}: ${String(err).split('\n')[0]}`);
        } finally {
          await context.close().catch(() => {});
        }
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  console.log('');

  // The desktop, held against another label's shots: the share of pixels that differ.
  const desktop: Record<string, number | null> = {};
  if (compare) {
    for (const r of rows) {
      const name = `${r.role}-${r.key}.png`;
      const a = path.join(ROOT, '.responsive-out/mobile', compare, '1280', name);
      const b = path.join(rawDir, '1280', name);
      if (!existsSync(a) || !existsSync(b)) { desktop[name] = null; continue; }
      const [x, y] = await Promise.all([a, b].map((f) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
      if (x.info.width !== y.info.width || x.info.height !== y.info.height) { desktop[name] = 1; continue; }
      let diff = 0;
      for (let i = 0; i < x.data.length; i += 3) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 24) diff++;
      desktop[name] = diff / (x.info.width * x.info.height);
    }
  }

  writeFileSync(path.join(rawDir, 'metrics.json'), JSON.stringify({ label, rows, desktop }, null, 1));
  writeFileSync(path.join(outDir, `metrics-${label}.md`), report(label, rows, compare, desktop));
  console.log(`${rows.length} screens, ${rows.filter((r) => r.error || Object.values(r.tablet ?? {}).some((t) => typeof t === 'string')).length} failed. ${path.relative(ROOT, outDir)}/metrics-${label}.md`);
}

const ROLE_AR: Record<MockRole, string> = { owner: 'المالك', cashier: 'الكاشير', tailor: 'الخياط' };
function report(label: string, rows: Row[], compare: string | undefined, desktop: Record<string, number | null>): string {
  const cell = (n: number | null | undefined) => (n == null ? '—' : String(n));
  const lines = rows.map((r) => {
    const m = r.metrics;
    const d = compare ? desktop[`${r.role}-${r.key}.png`] : undefined;
    const dCell = compare ? ` ${d == null ? '—' : d === 0 ? 'مطابقة' : `${(d * 100).toFixed(2)}%`} |` : '';
    if (!m) return `| ${ROLE_AR[r.role]} | ${r.key} | ${r.error ?? 'ما انقاست'} | | | | | |${dCell}`;
    return `| ${ROLE_AR[r.role]} | ${r.key} | ${m.chromeTop} | ${m.chromeBottom} | ${cell(m.firstDataTop)} | ${cell(m.fullItems)} | ${cell(m.smallestTarget)} (${m.targetsUnder44}) | ${m.inputsUnder16} |${dCell}`;
  });
  const lists = rows.filter((r) => r.list && r.metrics);
  const worst = (f: (m: MobileMetrics) => number | null) => lists.map((r) => f(r.metrics!)).filter((n): n is number => n != null);
  return [
    `# جوال 390×844: ${label}`,
    '',
    `seen-mobile-first-task.md. الواجهة من هذا الفرع على بيانات وهمية (scripts/responsive/mockBackend.ts)، والوقت ثابت ${NOW.toISOString().slice(0, 10)}. اللقطات في \`390/\`.`,
    '',
    '- **الكروم فوق/تحت:** ارتفاع الأشرطة الثابتة فوق الصفحة وتحتها (px).',
    '- **أول بيانات:** `top` لأول صف بيانات (اسم عميل أو صنف أو مورد) في الشاشة الأولى؛ «—» إذا ما طلع بدون تمرير.',
    '- **كاملة:** عدد الصفوف اللي تطلع كاملة بين الكروم فوق والكروم تحت.',
    '- **أصغر هدف:** أصغر ضلع لزر أو رابط أو حقل ظاهر (px)، وبين القوسين عدد اللي تحت 44.',
    '- **حقول <16:** حقول الكتابة اللي خطها أصغر من 16px (الآيفون يكبّر الصفحة عندها).',
    '',
    `| الدور | الشاشة | الكروم فوق | الكروم تحت | أول بيانات | كاملة | أصغر هدف | حقول <16 |${compare ? ` 1280 مقابل ${compare} |` : ''}`,
    `|---|---|---|---|---|---|---|---|${compare ? '---|' : ''}`,
    ...lines,
    '',
    '## الخلاصة (القوائم)',
    '',
    `- أعلى كروم فوق: ${Math.max(...rows.filter((r) => r.metrics).map((r) => r.metrics!.chromeTop))}px.`,
    `- أول بيانات: من ${Math.min(...worst((m) => m.firstDataTop))} إلى ${Math.max(...worst((m) => m.firstDataTop))}px، و${lists.filter((r) => r.metrics!.firstDataTop == null).length} قائمة ما يطلع فيها صف بدون تمرير.`,
    `- صفوف كاملة في أول شاشة: من ${Math.min(...worst((m) => m.fullItems))} إلى ${Math.max(...worst((m) => m.fullItems))}.`,
    `- حقول تحت 16px في كل الشاشات: ${rows.reduce((n, r) => n + (r.metrics?.inputsUnder16 ?? 0), 0)}.`,
    '',
    ...tabletReport(rows),
  ].join('\n');
}

/** The tablet's table: upright (768, 820) the cards' columns; every size, the sideways scroll. */
function tabletReport(rows: Row[]): string[] {
  const measured = rows.filter((r) => r.tablet);
  if (!measured.length) return [];
  const at = (r: Row, w: number) => r.tablet?.[w];
  const cell = (r: Row, w: number) => {
    const m = at(r, w);
    if (m == null) return '—';
    if (typeof m === 'string') return m;
    const scroll = m.overflowX ? `**عرضي ${m.overflowX}**` : 'عرضي 0';
    return w < 1024 && r.list ? `${m.columns} عمود، ${scroll}` : scroll;
  };
  const scrolls = (w: number) => measured.filter((r) => { const m = at(r, w); return typeof m === 'object' && m.overflowX > 0; }).map((r) => `${ROLE_AR[r.role]} ${r.key}`);
  const twoUp = (w: number) => measured.filter((r) => { const m = at(r, w); return r.list && typeof m === 'object' && m.columns >= 2; }).length;
  const lists = measured.filter((r) => r.list).length;
  return [
    '## التابلت (قرار 15 ديسمبر)',
    '',
    'بالطول (768×1024 و820×1180) هيكل الجوال والبطاقات عمودين، وبالعرض (1024×768 و1180×820) هيكل الكمبيوتر بدون تمرير عرضي. **عمود:** كم صف بيانات جنب بعض في أول شاشة (القوائم). **عرضي:** كم px تتمرر الصفحة بالعرض. اللقطات في `.responsive-out/mobile/<label>/<العرض>/`.',
    '',
    '| الدور | الشاشة | 768 | 820 | 1024 | 1180 |',
    '|---|---|---|---|---|---|',
    ...measured.map((r) => `| ${ROLE_AR[r.role]} | ${r.key} | ${TABLETS.map((w) => cell(r, w)).join(' | ')} |`),
    '',
    `- القوائم بعمودين: على 768 ${twoUp(768)} من ${lists}، وعلى 820 ${twoUp(820)} من ${lists}.`,
    ...TABLETS.map((w) => `- تمرير عرضي على ${w}: ${scrolls(w).length ? scrolls(w).join('، ') : 'ولا شاشة'}.`),
    '',
  ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
