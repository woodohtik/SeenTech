// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import ar from '../../i18n/locales/ar.json';
import en from '../../i18n/locales/en.json';
import ur from '../../i18n/locales/ur.json';
import matrix from '../../shared/permissionsMatrix.json';
import { NAVIGATION_CONFIG } from '../../config/navigation';
import { TOUR_STEPS } from '../../config/tourSteps';
import { HELP_CLIP_IDS, canSeeClip, clipForPath, clipTitleKey, helpClip, navClip, type ClipId } from './helpClips';
import type { ClipEntry } from './clips/manifest';

// seen-help-clips-task.md, phase 1 (the engine and four clips) and phase 3; seen-help-clips-real-task.md §5 (the clips recorded).
afterEach(cleanup);

const lookup = (dict: unknown, key: string): unknown => key.split('.').reduce<any>((o, p) => (o && typeof o === 'object' ? o[p] : undefined), dict);
const roleCan = (role: string) => (key: string) => (matrix.roles as Record<string, string[]>)[role].includes(key);

describe('the clips are recordings of Seen itself (seen-help-clips-real-task.md)', () => {
  const manifest = JSON.parse(readFileSync('public/help-clips/manifest.json', 'utf8')) as { version: number; clips: Record<string, ClipEntry> };

  it('four: «الطلبات», «طلب جديد», «العملاء», «الصندوق» (the other 33 after «كمّل»)', () => {
    expect([...HELP_CLIP_IDS].sort()).toEqual(['cash', 'customers', 'new_order', 'orders']);
  });

  it.each(HELP_CLIP_IDS.map((id) => [id]))('%s: its mp4 and poster, 6 to 16 seconds, steps rising inside it, each line in ar.json', (id) => {
    const c = manifest.clips[id];
    expect(c, `${id} is not in public/help-clips/manifest.json: npm run clips -- ${id}`).toBeDefined();
    expect(c.file).toMatch(new RegExp(`^${id}\\.[0-9a-f]{8}\\.mp4$`));
    expect(c.poster).toMatch(new RegExp(`^${id}\\.[0-9a-f]{8}\\.jpg$`));
    expect(existsSync(`public/help-clips/${c.file}`), c.file).toBe(true);
    expect(existsSync(`public/help-clips/${c.poster}`), c.poster).toBe(true);
    expect(c.duration).toBeGreaterThanOrEqual(6);
    expect(c.duration).toBeLessThanOrEqual(16);
    expect(c.steps.length).toBeGreaterThanOrEqual(2);
    c.steps.forEach((s, i) => {
      expect(lookup(ar, s.capKey), s.capKey).toEqual(expect.any(String));
      expect(s.capKey.startsWith(`help.clips.${id}.`), s.capKey).toBe(true);
      expect(s.at).toBeGreaterThanOrEqual(0);
      expect(s.at).toBeLessThan(c.duration);
      if (i > 0) expect(s.at, `${id} step ${i + 1}`).toBeGreaterThan(c.steps[i - 1].at);
    });
    expect(c.appCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(c.watch.length).toBeGreaterThan(0);
    for (const modules of [['pos'], ['orders']]) expect(lookup(ar, clipTitleKey(id as ClipId, modules)), id).toEqual(expect.any(String));
  });

  it('each one 250 KB at most, all of them 8 MB at most; no file in the folder the manifest does not name', () => {
    const named = Object.values(manifest.clips).flatMap((c) => [c.file, c.poster]);
    let total = 0;
    for (const c of Object.values(manifest.clips)) {
      const bytes = statSync(`public/help-clips/${c.file}`).size;
      expect(bytes, c.file).toBeLessThanOrEqual(250_000);
      total += bytes;
    }
    expect(total).toBeLessThanOrEqual(8_000_000);
    expect(readdirSync('public/help-clips').filter((f) => f !== 'manifest.json' && !named.includes(f))).toEqual([]);
  });

  it('no drawn scene is left, and nothing of the clips is in the first bundle (the manifest is fetched)', () => {
    expect(existsSync('src/components/help/clips/scenes')).toBe(false);
    expect(existsSync('src/components/help/clips/mini.tsx')).toBe(false);
    const src = readFileSync('src/components/help/helpClips.ts', 'utf8') + readFileSync('src/components/help/clips/manifest.ts', 'utf8');
    expect(src).not.toMatch(/import .*help-clips|manifest\.json['"]\)?;?\s*$/m);
    expect(src).toMatch(/fetch\(/);
  });

  it('every line of the clips is in English and Urdu too, for now in Arabic', () => {
    const keys = (o: any, p: string): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}.${k}`) : [`${p}.${k}`]));
    const all = keys(lookup(ar, 'help.clips'), 'help.clips');
    expect(all.length).toBeGreaterThan(20);
    for (const k of all) {
      expect(lookup(en, k), `en ${k}`).toEqual(expect.any(String));
      expect(lookup(ur, k), `ur ${k}`).toEqual(expect.any(String));
    }
  });
  it.todo('help.clips in English and Urdu: translated, not the Arabic copied (seen-help-clips-task.md: «الإنجليزي والأردو بعدين بترجمة بس»)');
});

describe('who sees which clip: the permissions of navigation.ts and tourSteps.ts, no table of its own', () => {
  const nav = (id: string) => NAVIGATION_CONFIG.find((i) => i.id === id)!;
  const step = (id: string) => TOUR_STEPS.find((s) => s.id === id)!;

  it('a section\'s clip has its section\'s permission; a button\'s has its tour step\'s, and its anchor', () => {
    expect(helpClip('orders')).toMatchObject({ nav: 'orders', permission: nav('orders').permission });
    expect(helpClip('customers')).toMatchObject({ nav: 'customers', permission: nav('customers').permission });
    expect(helpClip('cash')).toMatchObject({ nav: 'sales', permissions: nav('sales').permissions });
    expect(helpClip('new_order')).toMatchObject({ tour: 'orders_new', permission: step('orders_new').permission, anchor: step('orders_new').element });
    expect(navClip('orders')).toBe('orders');
    expect(navClip('sales')).toBe('cash');
    expect(navClip('settings')).toBeNull();
  });

  it('helpClips.ts names no permission itself', () => {
    const src = readFileSync('src/components/help/helpClips.ts', 'utf8');
    expect(src).not.toMatch(/['"`](dashboard|orders|sales|invoices|shifts|customers|inventory|suppliers|reports|settings)\.[a-z_]+['"`]/);
  });

  it('the tailor: «الطلبات» only; no «العملاء», no «الصندوق»', () => {
    const can = roleCan('tailor');
    expect(canSeeClip(helpClip('orders'), can, true)).toBe(true);
    expect(canSeeClip(helpClip('customers'), can, true)).toBe(false);
    expect(canSeeClip(helpClip('cash'), can, true)).toBe(false);
  });

  it('the cashier: the box, the orders and the customers', () => {
    const can = roleCan('cashier');
    for (const id of ['orders', 'cash', 'customers'] as ClipId[]) expect(canSeeClip(helpClip(id), can, true), id).toBe(true);
  });

  it('a shop without the selling screen: a selling clip is left out; «الصندوق والفواتير» stays (the section stays)', () => {
    const all = () => true;
    expect(canSeeClip({ ...helpClip('orders'), needsPos: true }, all, false)).toBe(false);
    expect(canSeeClip({ ...helpClip('orders'), needsPos: true }, all, true)).toBe(true);
    expect(canSeeClip(helpClip('cash'), all, false)).toBe(true);
    expect(clipTitleKey('cash', ['orders'])).toBe('common.cash_and_invoices');
    expect(clipTitleKey('cash', ['pos'])).toBe('common.sales');
  });
});

describe('the page\'s clip (the phone\'s «▶ شاهد الشرح»)', () => {
  it.each([
    ['/orders', 'orders'], ['/orders/new', 'new_order'], ['/customers', 'customers'], ['/sales', 'cash'],
    ['/customers/abc', null], ['/settings', null], ['/dashboard', null],
  ])('%s → %s', (path, id) => {
    expect(clipForPath(path)).toBe(id);
  });
});
