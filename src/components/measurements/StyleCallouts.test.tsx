// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CalloutLeads, chosenStyleGroups, StyleCalloutStage, StylePrefsStrip } from './StyleCallouts';
import { STYLE_ANCHORS } from './figureStyleZones';
import { CALLOUT } from './styleCalloutLayout';
import type { FigureStyleZones } from './ThobeStyleZones';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-thobe-tap-style-prefs-task.md, the update of 7 December: the chosen
// options around the thobe -- cards with arrows beside it, or one line under it.
afterEach(cleanup);

const ALL = {
  collarType: 'classic', collarTip: 'round', collarPadding: 'hard', pocketShape: 'flap', pocketType: 'visible',
  cuffStyle: 'button', cuffType: 'round', jabzorShape: 'square', closureType: 'zipper', closureVisibility: 'visible',
  chestStyle: 'pleated', shoulderStyle: 'padded', cuttingType: 'saudi',
};
const PARTS = ['neck', 'chest', 'sleeve', 'closure', 'cutting'] as const;
const zones = (values: Record<string, string>, over: Partial<FigureStyleZones> = {}): FigureStyleZones => ({
  values, parts: [...PARTS], counts: {}, active: null, panelId: 'win', onPick: vi.fn(), styleRows: [], ...over,
});
const stage = (z: FigureStyleZones, figureWidth = 640) => render(
  <StyleCalloutStage zones={z} figureWidth={figureWidth}><div data-figure="" style={{ width: figureWidth }} /></StyleCalloutStage>,
);
const top = (el: Element) => parseFloat((el as HTMLElement).style.top);

describe('the cards beside the thobe', () => {
  it('a card for each chosen option, on its group\'s side of the drawing; nothing for what is not chosen', () => {
    const { container } = stage(zones({ collarType: 'classic', pocketShape: 'flap' }));
    const side = (s: string) => [...container.querySelectorAll(`[data-callout-side="${s}"] [data-callout]`)].map((el) => el.getAttribute('data-callout'));
    expect(side('L')).toEqual(['collarType']);
    expect(side('R')).toEqual(['pocketShape']);
    const card = container.querySelector('[data-callout="collarType"]')!;
    expect(card.textContent).toContain('measurements.style_group.collarType');
    expect(card.textContent).toContain('measurements.style.collarType.classic');
    expect(card.querySelector('svg')).toBeTruthy();
  });

  it('the left cards, the drawing, the right cards: in that order on the screen, whatever the language', () => {
    const { container } = stage(zones({ collarType: 'classic', pocketShape: 'flap' }));
    const root = container.querySelector('[data-style-callouts="beside"]') as HTMLElement;
    expect(root.dir).toBe('ltr');
    expect([...root.children].map((c) => c.getAttribute('data-callout-side') ?? c.getAttribute('data-callout-lines') ?? 'figure')).toEqual(['L', 'L', 'figure', 'R', 'R']);
    // A card reads in the page's direction.
    expect((container.querySelector('[data-callout]') as HTMLElement).dir).toBe('rtl');
  });

  it('pressing a card opens its part\'s window', () => {
    const z = zones({ cuffType: 'round', closureType: 'zipper' });
    const { container } = stage(z);
    fireEvent.click(container.querySelector('[data-callout="cuffType"]')!);
    expect(z.onPick).toHaveBeenLastCalledWith('sleeve');
    fireEvent.click(container.querySelector('[data-callout="closureType"]')!);
    expect(z.onPick).toHaveBeenLastCalledWith('closure');
    expect(container.querySelector('[data-callout]')!.getAttribute('aria-controls')).toBe('win');
  });

  it.each([[240], [640], [800]])('all 13 chosen on a %ipx thobe: no card on another, each side top to bottom in its points\' order, one arrow each', (width) => {
    const { container } = stage(zones(ALL), width);
    expect(container.querySelectorAll('[data-callout]')).toHaveLength(13);
    for (const s of ['L', 'R'] as const) {
      const cards = [...container.querySelectorAll(`[data-callout-side="${s}"] [data-callout]`)];
      expect(cards).toHaveLength(s === 'L' ? 6 : 7);
      const tops = cards.map(top);
      const ys = cards.map((c) => STYLE_ANCHORS[c.getAttribute('data-callout') as keyof typeof STYLE_ANCHORS].y);
      for (let i = 1; i < cards.length; i++) {
        expect(tops[i]).toBeGreaterThanOrEqual(tops[i - 1] + CALLOUT.cardH + CALLOUT.gap - 0.001);
        expect(ys[i]).toBeGreaterThan(ys[i - 1]);
      }
      expect(tops[0]).toBeGreaterThanOrEqual(0);
      const column = container.querySelector(`[data-callout-side="${s}"]`) as HTMLElement;
      expect(tops[tops.length - 1] + CALLOUT.cardH).toBeLessThanOrEqual(parseFloat(column.style.height) + 0.001);
      expect(container.querySelectorAll(`[data-callout-lines="${s}"] g`)).toHaveLength(cards.length);
    }
  });

  it('a choice in a part the shop does not offer has no card', () => {
    const { container } = stage(zones({ cuttingType: 'saudi', collarType: 'classic' }, { parts: ['neck'] }));
    expect([...container.querySelectorAll('[data-callout]')].map((c) => c.getAttribute('data-callout'))).toEqual(['collarType']);
  });
});

describe('the dots and lines on the thobe', () => {
  it('each chosen one: a dot on its place and a level line to the drawing\'s edge on its side; they take no press', () => {
    const { container } = render(<svg><CalloutLeads groups={['collarType', 'cuffType']} scale={0.5} /></svg>);
    const lead = (g: string) => container.querySelector(`[data-lead="${g}"]`)!;
    const line = (g: string) => ['x1', 'y1', 'x2', 'y2'].map((a) => Number(lead(g).querySelector('line')!.getAttribute(a)));
    expect(line('collarType')).toEqual([416, 92, 0, 92]);
    expect(line('cuffType')).toEqual([780, 482, 880, 482]);
    expect(lead('collarType').querySelector('circle')!.getAttribute('cx')).toBe('416');
    expect((container.querySelector('[data-callout-leads]') as SVGElement).style.pointerEvents).toBe('none');
  });

  it('chosenStyleGroups: what has a value, among the parts offered', () => {
    expect(chosenStyleGroups({ values: { collarType: 'classic', cuttingType: 'saudi', pocketShape: '' }, parts: ['neck', 'chest'] })).toEqual(['collarType']);
  });
});

describe('the line under the thobe', () => {
  it('nothing chosen: it says what to do (or nothing, where the screen already says it)', () => {
    const { container, rerender } = render(<StylePrefsStrip zones={zones({})} />);
    expect(container.querySelector('[data-style-strip]')!.textContent).toBe('measurements.style_tap.hint');
    rerender(<StylePrefsStrip zones={zones({})} hint={false} />);
    expect(container.querySelector('[data-style-strip]')).toBeNull();
  });

  it('the count and a chip for each chosen one; pressing a chip opens its part\'s window', () => {
    const z = zones({ collarType: 'classic', pocketShape: 'flap' });
    const { container } = render(<StylePrefsStrip zones={z} />);
    expect(container.textContent).toContain('measurements.style_tap.chosen:2');
    const chips = [...container.querySelectorAll('[data-strip-chip]')];
    expect(chips.map((c) => c.getAttribute('data-strip-chip'))).toEqual(['collarType', 'pocketShape']);
    expect(chips[1].textContent).toContain('measurements.style.pocketShape.flap');
    fireEvent.click(chips[1]);
    expect(z.onPick).toHaveBeenCalledWith('chest');
  });

  it('one line of 44px: what does not fit is not shown, and «الكل» is offered only then', () => {
    const { container } = render(<StylePrefsStrip zones={zones({ collarType: 'classic' })} />);
    const row = container.querySelector('[data-style-strip-row]') as HTMLElement;
    expect(row.className).toContain('max-h-11');
    expect(row.className).toContain('overflow-hidden');
    expect(screen.queryByRole('button', { name: 'measurements.style_tap.all' })).toBeNull();
  });

  it('more than fit: «الكل» shows them all on as many lines as they take, «إخفاء» goes back to one', () => {
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300);
    const client = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(44);
    const { container } = render(<StylePrefsStrip zones={zones(ALL)} />);
    const row = () => container.querySelector('[data-style-strip-row]') as HTMLElement;
    const all = screen.getByRole('button', { name: 'measurements.style_tap.all' });
    expect(all.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(all);
    expect(row().className).not.toContain('overflow-hidden');
    expect(container.querySelectorAll('[data-strip-chip]')).toHaveLength(13);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.less' }));
    expect(row().className).toContain('overflow-hidden');
    scroll.mockRestore(); client.mockRestore();
  });
});
