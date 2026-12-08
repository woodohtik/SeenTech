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

// seen-piece-measure-fit-screen-task.md, phase 3: the piece's thobe with what is chosen on both its sides --
// every card in the stage, none on another nor on the thobe, with six and with thirteen preferences.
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

describe('the chosen preferences beside the piece\'s thobe', () => {
  it('the heading counts what is chosen, and the stage cuts nothing loose: it has no scroll of its own', () => {
    show(zones(SIX), 410, 400);
    expect(document.querySelector('[data-prefs-count]')!.getAttribute('data-prefs-count')).toBe('6');
    expect(document.querySelector('[data-prefs-count]')!.textContent).toBe('orders.line_page.prefs_count:6');
    const stage = document.querySelector('[data-prefs-stage]')!;
    expect(stage.className).toContain('overflow-hidden');
    expect(stage.className).not.toMatch(/overflow-(y-)?(auto|scroll)/);
  });

  it('six and thirteen, in the side column and on a phone: each card in the stage, on its side, none on another nor on the thobe', () => {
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
        // Every card has its arrow to its place on the thobe.
        expect(document.querySelectorAll('[data-prefs-arrow]')).toHaveLength(boxes.length);
        const more = document.querySelector('[data-prefs-more]');
        const hidden = Object.keys(values).length - boxes.length;
        expect(!!more).toBe(hidden > 0);
        if (more) expect(more.textContent).toBe(`orders.fit.more_prefs:${hidden}`);
      }
    }
  });

  it('thirteen in a tall column: all thirteen have a card', () => {
    show(zones(ALL), 450, 620);
    expect(cards()).toHaveLength(13);
    expect(document.querySelector('[data-prefs-more]')).toBeNull();
  });

  it('a short stage: what has no line is behind «+العدد تفضيلات», which opens the whole list', () => {
    const onAll = show(zones(ALL), 410, 200);
    const more = document.querySelector('[data-prefs-more]') as HTMLElement;
    expect(more).toBeTruthy();
    // The button is in the stage's last line, off every card.
    expect(more.className).toContain('bottom-0');
    expect(px(more, 'height')).toBe(CARD.h);
    const line = 200 - CARD.h;
    for (const c of cards().filter((el) => el.getAttribute('data-callout-side') === (more.style.right ? 'R' : 'L'))) expect(px(c, 'top') + CARD.h).toBeLessThanOrEqual(line);
    fireEvent.click(more);
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it('a card shows its group and the choice; pressing it opens its part', () => {
    const z = zones(SIX);
    show(z, 410, 400);
    const card = document.querySelector('[data-callout="collarType"]')!;
    expect(card.children).toHaveLength(2);
    expect(card.getAttribute('title')).toContain(card.children[1].textContent!);
    fireEvent.click(card);
    expect(z.onPick).toHaveBeenCalledWith('neck');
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

  it('«عرض كل الخيارات» opens the whole list; with nothing chosen there are no cards and the thobe stays', () => {
    const onAll = show(zones({}), 410, 400);
    expect(cards()).toHaveLength(0);
    expect(document.querySelector('[data-measure-thobe]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(onAll).toHaveBeenCalledTimes(1);
  });
});
