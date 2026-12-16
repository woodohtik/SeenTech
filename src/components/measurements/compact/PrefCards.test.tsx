// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { PrefCards } from './PrefCards';
import { CARD } from './compactFit';
import type { CalloutEntry, PrefButton } from '../StyleCallouts';

let dir: 'rtl' | 'ltr' = 'rtl';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => dir } }),
}));

// seen-pref-shape-cards-task.md: a chosen preference's drawing is in its button beside its name, on the thobe's
// side of the button. seen-figure-measures-on-thobe-task.md: every preference is a button, chosen or not, with a ▾
// on its far side -- and nothing joins it to the thobe (the list it opens: PrefMenu.test.tsx).
afterEach(() => { cleanup(); dir = 'rtl'; });

const entry = (group: string, id: string, over: Partial<CalloutEntry> = {}): CalloutEntry => ({
  group: group as CalloutEntry['group'], groupLabel: `group ${group}`, value: id, label: `option ${id}`, option: { id, imageUrl: null }, part: 'neck', ...over,
});
type Sides = Record<string, 'L' | 'R'>;
const button = (e: CalloutEntry): PrefButton => ({ group: e.group, groupLabel: e.groupLabel, part: e.part, entry: e, options: [] });
const unset = (group: string): PrefButton => ({ group: group as PrefButton['group'], groupLabel: `group ${group}`, part: 'neck', entry: null, options: [] });
const Cards = ({ width, prefs, sides = {} }: { width: number; prefs: PrefButton[]; sides?: Sides }) => (
  <div dir="ltr">
    <PrefCards width={width} prefs={prefs} onChoose={() => undefined} hidden={0} more={null} onAll={() => undefined}
      cards={prefs.map((p, i) => ({ key: p.group, side: sides[p.group] ?? 'R', x: (sides[p.group] ?? 'R') === 'R' ? 600 : 0, y: i * 50 }))} />
  </div>
);
const show = (width: number, entries: CalloutEntry[], sides?: Sides) => render(<Cards width={width} prefs={entries.map(button)} sides={sides} />);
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
    expect(card('collarType').getAttribute('aria-haspopup')).toBe('listbox');
  });

  it('the drawing changes with the choice', () => {
    const page = show(150, [entry('collarType', 'classic')]);
    const before = shape('collarType')!.innerHTML;
    page.rerender(<Cards width={150} prefs={[button(entry('collarType', 'mandarin'))]} />);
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
    expect(card('collarType').querySelector('svg:not([data-pref-arrow-down]), img')).toBeNull();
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
        expect(el.children).toHaveLength(3);
        expect((side === 'R' ? first : last).hasAttribute('data-pref-shape'), `${language} ${side}`).toBe(true);
        // The ▾ is on the far side: away from the thobe.
        expect((side === 'R' ? last : first).hasAttribute('data-pref-arrow-down'), `${language} ${side}`).toBe(true);
        const words = el.children[1];
        expect(words.getAttribute('dir')).toBe(language);
        expect(words.textContent).toBe(`group ${group}option ${group === 'collarTip' ? 'round' : 'classic'}`);
      }
    }
  });

  it('32 in a box of 38 from 140px, 26 in 32 under it, 24 in 28 under 118, and no drawing under 100: the words take the width', () => {
    for (const [width, art, box] of [[150, 32, 38], [140, 32, 38], [139, 26, 32], [118, 26, 32], [100, 24, 28]] as const) {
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

  it('not chosen: its name with «اختر», paler and dashed, no drawing, and still 44px', () => {
    render(<Cards width={150} prefs={[unset('collarType'), button(entry('pocketShape', 'flap'))]} />);
    const el = card('collarType');
    expect(el.textContent).toBe('group collarTypemeasurements.style_tap.choose');
    expect(el.hasAttribute('data-chosen')).toBe(false);
    expect(el.className).toContain('border-dashed');
    expect(shape('collarType')).toBeNull();
    expect(el.querySelector('[data-pref-arrow-down]')).not.toBeNull();
    expect(el.style.height).toBe(`${CARD.h}px`);
    expect(el.getAttribute('title')).toBe('group collarType: measurements.style_tap.choose');
    expect(card('pocketShape').hasAttribute('data-chosen')).toBe(true);
    expect(card('pocketShape').className).not.toContain('border-dashed');
  });

  it('no arrow, no dot, no line to the thobe', () => {
    show(150, [entry('collarType', 'classic'), entry('pocketShape', 'flap')]);
    expect(document.querySelector('[data-prefs-arrows], [data-prefs-arrow], [data-arrow-dot], [data-arrow-line], [data-arrow-head], line, circle[data-arrow-dot]')).toBeNull();
  });
});
