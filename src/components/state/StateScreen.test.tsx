// @vitest-environment jsdom
import React from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../../i18n/config';

// seen-state-screens-task.md: the scene, the panel over it, and what is left when the scene cannot load.
const load = vi.hoisted(() => ({ fail: false }));
vi.mock('./sceneLoader', async (real) => {
  const actual = await real<typeof import('./sceneLoader')>();
  return { ...actual, readyScene: () => null, loadScene: () => (load.fail ? Promise.reject(new Error('Failed to fetch dynamically imported module')) : actual.loadScene()) };
});
import StateScreen from './StateScreen';
import { StateTitle } from './StateParts';

const show = (props: Partial<React.ComponentProps<typeof StateScreen>> = {}) =>
  render(<StateScreen scene="locked" shopName="محل السعد" {...props}><StateTitle>العنوان</StateTitle></StateScreen>);
const scene = async () => { await waitFor(() => expect(document.querySelector('svg[data-scene]')).toBeTruthy()); return document.querySelector<SVGSVGElement>('svg[data-scene]')!; };

beforeEach(() => { load.fail = false; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('the shop\'s own name on the sign, as text', async () => {
  show({ shopName: '<b>محل</b>' });
  const svg = await scene();
  expect(svg.querySelector('[data-s="neon"] text')!.textContent).toBe('<b>محل</b>');
  expect(svg.querySelector('b')).toBeNull();
});

it('a name not known: «سين»; an empty one: the scene of an account with no shop', async () => {
  show({ shopName: undefined });
  expect((await scene()).querySelector('[data-s="neon"] text')!.textContent).toBe('سين');
  cleanup();
  show({ shopName: '  ' });
  expect((await scene()).dataset.scene).toBe('account');
});

it('the words are there before the scene, and stay when it cannot load', async () => {
  load.fail = true;
  show();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('العنوان');
  await act(async () => { await Promise.resolve(); });
  expect(document.querySelector('svg[data-scene]')).toBeNull();
  expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
});

it('the endless motion stops while the tab is hidden', async () => {
  show();
  const svg = await scene();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(svg.classList.contains('is-paused')).toBe(true);
  hidden.mockReturnValue(false);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(svg.classList.contains('is-paused')).toBe(false);
});

it('less motion: the same scene, already at its end', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  show({ scene: 'paid' });
  const svg = await scene();
  await waitFor(() => expect(svg.querySelector<SVGElement>('[data-s="shut"]')!.style.transform).toBe('translateY(-346px)'));
  expect(svg.dataset.day).toBe('1');
  expect(svg.querySelector('[data-s="plaqueText"]')!.textContent).toBe('مفتوح');
  vi.unstubAllGlobals();
});

it('drawn in the code: no outside picture, no raw HTML, and each file under 400 lines', () => {
  const files = ['', '/scene'].flatMap((d) => readdirSync(`src/components/state${d}`).filter((f) => /\.(tsx?|css)$/.test(f) && !f.includes('.test.')).map((f) => `src/components/state${d}/${f}`));
  expect(files.length).toBeGreaterThan(8);
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    expect(text.split('\n').length, f).toBeLessThan(400);
    expect(text, f).not.toContain('dangerouslySetInnerHTML');
    if (f.includes('/scene/')) expect(text, f).not.toMatch(/<image|https?:|react-i18next|useContext/);
  }
});
