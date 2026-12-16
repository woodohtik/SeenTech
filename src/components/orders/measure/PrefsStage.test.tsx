// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PrefsStage } from './PrefsStage';
import { CARD } from '../../measurements/compact/compactFit';
import { STYLE_ANCHORS } from '../../measurements/figureStyleZones';
import type { FigureStyleZones } from '../../measurements/ThobeStyleZones';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-piece-measure-fit-screen-task.md, phase 3: the piece's thobe with its preferences on both its sides -- every
// button in the stage, none on another nor on the thobe. seen-figure-measures-on-thobe-task.md: all thirteen are
// there, chosen or not, and no line joins one to the thobe.
afterEach(cleanup);

const ALL = {
  collarType: 'classic', collarTip: 'round', collarPadding: 'hard', pocketShape: 'flap', pocketType: 'visible',
  cuffStyle: 'button', cuffType: 'round', jabzorShape: 'square', closureType: 'zipper', closureVisibility: 'visible',
  chestStyle: 'pleated', shoulderStyle: 'padded', cuttingType: 'saudi',
};
const SIX = Object.fromEntries(Object.entries(ALL).filter(([k]) => ['collarType', 'collarPadding', 'pocketShape', 'closureType', 'cuffType', 'cuttingType'].includes(k)));
const PARTS = ['neck', 'chest', 'sleeve', 'closure', 'cutting'] as const;
const zones = (values: Record<string, string>, over: Partial<FigureStyleZones> = {}): FigureStyleZones => ({
  values, parts: [...PARTS], counts: {}, active: null, panelId: 'win', onPick: vi.fn(), styleRows: [], ...over,
});
const show = (z: FigureStyleZones, w: number, h: number, onAll = vi.fn()) => { render(<PrefsStage zones={z} onAll={onAll} box={{ w, h }} />); return onAll; };
const px = (el: Element, side: 'left' | 'top' | 'width' | 'height') => parseFloat((el as HTMLElement).style[side]);
const rect = (el: Element) => ({ x: px(el, 'left'), y: px(el, 'top'), w: px(el, 'width'), h: px(el, 'height') });
const overlap = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const cards = () => [...document.querySelectorAll('[data-callout]')];
const NO_LINE = '[data-prefs-arrows], [data-prefs-arrow], [data-arrow-dot], [data-arrow-head], [data-arrow-line]';

describe('the preferences beside the piece\'s thobe', () => {
  it('the heading counts what is chosen, and the stage cuts nothing loose: it has no scroll of its own', () => {
    show(zones(SIX), 410, 400);
    expect(document.querySelector('[data-prefs-count]')!.getAttribute('data-prefs-count')).toBe('6');
    expect(document.querySelector('[data-prefs-count]')!.textContent).toBe('orders.line_page.prefs_count:6');
    const stage = document.querySelector('[data-prefs-stage]')!;
    expect(stage.className).toContain('overflow-hidden');
    expect(stage.className).not.toMatch(/overflow-(y-)?(auto|scroll)/);
  });

  it('six and thirteen chosen, in the side column and on a phone: each button in the stage, on its side, none on another nor on the thobe', () => {
    for (const [w, h] of [[410, 400], [356, 330], [450, 620], [340, 440]]) {
      for (const values of [SIX, ALL]) {
        cleanup();
        show(zones(values), w, h);
        const thobe = rect(document.querySelector('[data-measure-thobe]')!);
        const boxes = cards().map(rect);
        expect(boxes.length).toBeGreaterThan(0);
        for (const [i, b] of boxes.entries()) {
          expect(b.h).toBe(CARD.h);
          expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w).toBeLessThanOrEqual(w + 0.01); expect(b.y + b.h).toBeLessThanOrEqual(h + 0.01);
          expect(overlap(b, thobe), `${w}x${h}: a card on the thobe`).toBe(false);
          const key = cards()[i].getAttribute('data-callout') as keyof typeof STYLE_ANCHORS;
          expect(cards()[i].getAttribute('data-callout-side')).toBe(STYLE_ANCHORS[key].side);
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j]), `${w}x${h}`).toBe(false);
        expect(document.querySelector(NO_LINE)).toBeNull();
        const more = document.querySelector('[data-prefs-more]');
        const hidden = 13 - boxes.length;
        expect(!!more).toBe(hidden > 0);
        // What is chosen is not behind it while one not chosen shows.
        const on = cards().filter((c) => c.hasAttribute('data-chosen')).length;
        if (on < Object.keys(values).length) expect(on).toBe(boxes.length);
        if (more) expect(more.textContent).toBe(`orders.fit.more_prefs:${hidden}`);
      }
    }
  });

  it('a tall column: all thirteen have a button, whatever is chosen', () => {
    for (const values of [ALL, SIX, {}]) {
      cleanup();
      show(zones(values), 450, 620);
      expect(cards()).toHaveLength(13);
      expect(cards().filter((c) => c.hasAttribute('data-chosen'))).toHaveLength(Object.keys(values).length);
      expect(document.querySelector('[data-prefs-more]')).toBeNull();
    }
  });

  it('the shortest phone (360x640): every line is a chosen one\'s, and the rest are counted on the heading\'s button', () => {
    const onAll = show(zones(SIX), 306, 144);
    expect(cards()).toHaveLength(6);
    for (const c of cards()) expect(c.hasAttribute('data-chosen')).toBe(true);
    expect(document.querySelector('[data-prefs-stage] [data-prefs-more]')).toBeNull();
    const all = document.querySelector('[data-prefs-all]')!;
    expect(all.hasAttribute('data-prefs-more')).toBe(true);
    expect(all.textContent).toContain('orders.fit.more_prefs:7');
    fireEvent.click(all);
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it('a short phone: the six chosen are there, and the rest are counted', () => {
    show(zones(SIX), 328, 216);
    expect(cards().filter((c) => c.hasAttribute('data-chosen'))).toHaveLength(6);
    expect(document.querySelector('[data-prefs-more]')!.textContent).toBe(`orders.fit.more_prefs:${13 - cards().length}`);
  });

  it('a short stage: what has no line is behind «+العدد تفضيلات», which opens the whole list', () => {
    const onAll = show(zones(ALL), 410, 200);
    const more = document.querySelector('[data-prefs-more]') as HTMLElement;
    expect(more).toBeTruthy();
    // The button is in the stage's last line, off every card.
    expect(px(more, 'top')).toBe(200 - CARD.h);
    expect(px(more, 'height')).toBe(CARD.h);
    const line = 200 - CARD.h;
    // Its column is the right one here (410 wide: the right cards start at 410 less a card).
    expect(px(more, 'left')).toBe(410 - px(more, 'width'));
    for (const c of cards().filter((el) => el.getAttribute('data-callout-side') === 'R')) expect(px(c, 'top') + CARD.h).toBeLessThanOrEqual(line);
    fireEvent.click(more);
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it('a button shows its preference and the choice; pressing it opens its own list, and a choice is given to the page', () => {
    const onChoose = vi.fn();
    const z = zones(SIX, { onChoose });
    show(z, 410, 400);
    const card = document.querySelector('[data-callout="collarType"]')!;
    expect(card.getAttribute('title')).toBe('measurements.style_group.collarType: measurements.style.collarType.classic');
    fireEvent.click(card);
    expect(z.onPick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('option', { name: 'measurements.style.collarType.mandarin' }));
    expect(onChoose).toHaveBeenCalledWith('collarType', 'mandarin');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('the thobe is the parts to press; the keyboard gets each part as a button of its own', () => {
    const markRef = vi.fn();
    const z = zones(SIX, { markRef, counts: { neck: 2 } });
    show(z, 410, 400);
    fireEvent.click(document.querySelector('[data-measure-thobe] [data-zone="chest"]')!);
    expect(z.onPick).toHaveBeenCalledWith('chest');
    const parts = [...document.querySelectorAll('[data-prefs-parts] [data-part]')];
    expect(parts.map((b) => b.getAttribute('data-part'))).toEqual([...PARTS]);
    expect(parts[0].textContent).toContain('measurements.style_tap.mark_count:2');
    expect(markRef).toHaveBeenCalledWith('neck', parts[0]);
    fireEvent.click(parts[4]);
    expect(z.onPick).toHaveBeenCalledWith('cutting');
  });

  it('«عرض كل الخيارات» opens the whole list; with nothing chosen every button says «اختر» and the thobe stays', () => {
    const onAll = show(zones({}), 410, 400);
    expect(cards().length).toBeGreaterThan(0);
    for (const c of cards()) expect(c.textContent).toContain('measurements.style_tap.choose');
    expect(document.querySelector('[data-measure-thobe]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(onAll).toHaveBeenCalledTimes(1);
  });
});
