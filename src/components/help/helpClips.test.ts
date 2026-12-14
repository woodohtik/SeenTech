// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import ar from '../../i18n/locales/ar.json';
import en from '../../i18n/locales/en.json';
import ur from '../../i18n/locales/ur.json';
import matrix from '../../shared/permissionsMatrix.json';
import { NAVIGATION_CONFIG } from '../../config/navigation';
import { TOUR_STEPS } from '../../config/tourSteps';
import { HELP_CLIP_IDS, canSeeClip, clipDurationMs, clipForPath, clipTitleKey, helpClip, loadClipScene, navClip, type ClipId } from './helpClips';

// seen-help-clips-task.md, phase 1 (the engine and four clips) and phase 3 (the tests, before the code).
afterEach(cleanup);

const lookup = (dict: unknown, key: string): unknown => key.split('.').reduce<any>((o, p) => (o && typeof o === 'object' ? o[p] : undefined), dict);
const roleCan = (role: string) => (key: string) => (matrix.roles as Record<string, string[]>)[role].includes(key);

describe('the clips of phase 1', () => {
  it('four: «الطلبات», «طلب جديد», «العملاء», «الصندوق» (the other 33 after «كمّل»)', () => {
    expect([...HELP_CLIP_IDS].sort()).toEqual(['cash', 'customers', 'new_order', 'orders']);
  });

  it.each(HELP_CLIP_IDS.map((id) => [id]))('%s: its scene, 8 to 14 seconds, every line in ar.json', async (id) => {
    const scene = await loadClipScene(id as ClipId);
    expect(scene.steps.length).toBeGreaterThanOrEqual(3);
    expect(clipDurationMs(scene)).toBeGreaterThanOrEqual(8_000);
    expect(clipDurationMs(scene)).toBeLessThanOrEqual(14_000);
    for (const step of scene.steps) expect(lookup(ar, step.capKey), step.capKey).toEqual(expect.any(String));
    for (const modules of [['pos'], ['orders']]) expect(lookup(ar, clipTitleKey(id as ClipId, modules)), id).toEqual(expect.any(String));
  });

  it.each(HELP_CLIP_IDS.map((id) => [id]))('%s: each step points at something drawn in its scene at that moment', async (id) => {
    const { initial, steps, Scene } = await loadClipScene(id as ClipId);
    let s: Record<string, unknown> = { ...initial };
    for (const [i, step] of steps.entries()) {
      const { container } = render(React.createElement(Scene, { s }));
      if (step.at) expect(container.querySelector(`[data-k="${step.at}"]`), `${id} step ${i + 1}: ${step.at}`).not.toBeNull();
      cleanup();
      s = { ...s, ...step.state };
      for (const next of step.then ?? []) s = { ...s, ...next.state };
    }
    expect(() => render(React.createElement(Scene, { s }))).not.toThrow();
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
