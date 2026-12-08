// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { PrefCards } from './PrefCards';
import { CARD, prefCard } from './compactFit';
import type { CalloutEntry } from '../StyleCallouts';

let dir: 'rtl' | 'ltr' = 'rtl';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => dir } }),
}));

// seen-pref-shape-cards-task.md: a chosen preference's drawing is in its card beside its name, on the thobe's
// side of the card -- where the arrow comes in -- so the arrow from the preference's place points at its shape.
afterEach(() => { cleanup(); dir = 'rtl'; });

const entry = (group: string, id: string, over: Partial<CalloutEntry> = {}): CalloutEntry => ({
  group: group as CalloutEntry['group'], groupLabel: `group ${group}`, value: id, label: `option ${id}`, option: { id, imageUrl: null }, part: 'neck', ...over,
});
const at = { x: 300, y: 100 };
const onPick = vi.fn();
const show = (width: number, entries: CalloutEntry[], sides: Record<string, 'L' | 'R'> = {}) => render(
  <div dir="ltr">
    <PrefCards width={width} entries={entries} zones={{ onPick, panelId: 'win' }} hidden={0} more={null} onAll={() => undefined}
      cards={entries.map((e, i) => prefCard(e.group, sides[e.group] ?? 'R', (sides[e.group] ?? 'R') === 'R' ? 600 : 0, i * 50, width, at))} />
  </div>,
);
const card = (group: string) => document.querySelector<HTMLElement>(`[data-callout="${group}"]`)!;
const shape = (group: string) => card(group).querySelector<HTMLElement>('[data-pref-shape]');

describe('a preference\'s drawing in its card', () => {
  it('a built-in option: its drawing, beside the group\'s name and the option\'s', () => {
    show(150, [entry('collarType', 'classic')]);
    const box = shape('collarType')!;
    expect(box.querySelector('svg')).not.toBeNull();
    expect(box.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(card('collarType').textContent).toBe('group collarTypeoption classic');
    // The drawing is for the eye: the card's name is what it was.
    expect(box.getAttribute('aria-hidden')).toBe('true');
    expect(card('collarType').getAttribute('title')).toBe('group collarType: option classic');
    expect(card('collarType').getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('the drawing changes with the choice', () => {
    const page = show(150, [entry('collarType', 'classic')]);
    const before = shape('collarType')!.innerHTML;
    const next = [entry('collarType', 'mandarin')];
    page.rerender(
      <div dir="ltr">
        <PrefCards width={150} entries={next} zones={{ onPick, panelId: 'win' }} hidden={0} more={null} onAll={() => undefined} cards={[prefCard('collarType', 'R', 600, 0, 150, at)]} />
      </div>,
    );
    expect(shape('collarType')!.querySelector('svg')).not.toBeNull();
    expect(shape('collarType')!.innerHTML).not.toBe(before);
  });

  it('a shop\'s own option with a picture: its picture', () => {
    show(150, [entry('collarType', 'c_mine', { option: { id: 'c_mine', imageUrl: 'https://example.test/mine.png' } })]);
    const img = shape('collarType')!.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('https://example.test/mine.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(shape('collarType')!.querySelector('svg')).toBeNull();
  });

  it('a shop\'s own option with no picture, and an old value: words alone, no empty box', () => {
    show(150, [entry('collarType', 'c_mine'), entry('pocketShape', 'an-old-value')]);
    expect(shape('collarType')).toBeNull();
    expect(shape('pocketShape')).toBeNull();
    expect(card('collarType').textContent).toBe('group collarTypeoption c_mine');
    expect(card('collarType').querySelector('svg, img')).toBeNull();
  });

  it('the drawing is on the thobe\'s side of the card: left of a right card, right of a left one -- in Arabic and in English', () => {
    for (const language of ['rtl', 'ltr'] as const) {
      cleanup();
      dir = language;
      show(150, [entry('collarTip', 'round'), entry('collarType', 'classic')], { collarTip: 'R', collarType: 'L' });
      for (const [group, side] of [['collarTip', 'R'], ['collarType', 'L']] as const) {
        const el = card(group);
        // The card is laid out left to right whatever the language; its words keep the language's direction.
        expect(el.getAttribute('dir')).toBe('ltr');
        expect(el.getAttribute('data-callout-side')).toBe(side);
        const [first, last] = [el.firstElementChild!, el.lastElementChild!];
        expect(el.children).toHaveLength(2);
        expect((side === 'R' ? first : last).hasAttribute('data-pref-shape'), `${language} ${side}`).toBe(true);
        const words = side === 'R' ? last : first;
        expect(words.getAttribute('dir')).toBe(language);
        expect(words.textContent).toBe(`group ${group}option ${group === 'collarTip' ? 'round' : 'classic'}`);
      }
    }
  });

  it('32 in a box of 38 from 140px, 26 in 32 under it, and no drawing under 100: the words take the width', () => {
    for (const [width, art, box] of [[150, 32, 38], [140, 32, 38], [139, 26, 32], [118, 26, 32], [100, 26, 32]] as const) {
      cleanup();
      show(width, [entry('collarType', 'classic')]);
      const el = shape('collarType')!;
      expect(el.style.width, `${width}`).toBe(`${box}px`);
      expect(el.style.height, `${width}`).toBe(`${box}px`);
      expect(el.querySelector('svg')!.getAttribute('width')).toBe(String(art));
      expect(card('collarType').style.height).toBe(`${CARD.h}px`);
      expect(card('collarType').style.width).toBe(`${width}px`);
    }
    cleanup();
    show(99, [entry('collarType', 'classic')]);
    expect(shape('collarType')).toBeNull();
    expect(card('collarType').textContent).toBe('group collarTypeoption classic');
  });

  it('the box takes its colours from the theme: no fixed colour, so the night theme has its own', () => {
    show(150, [entry('collarType', 'classic')]);
    const el = shape('collarType')!;
    expect(el.className).toContain('bg-brand/10');
    expect(el.className).toContain('text-brand');
    expect(el.className).not.toMatch(/#[0-9A-Fa-f]{3,6}/);
    expect(el.getAttribute('style') ?? '').not.toMatch(/#|rgb/);
  });

  it('pressing a card still opens its part', () => {
    show(150, [entry('collarType', 'classic')]);
    fireEvent.click(card('collarType'));
    expect(onPick).toHaveBeenCalledWith('neck');
  });
});
