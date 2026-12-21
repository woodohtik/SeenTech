// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PrefCards } from './PrefCards';
import { menuPlace } from './prefMenuPlace';
import { usePrefButtons } from '../StyleCallouts';
import { STYLE_ANCHORS } from '../figureStyleZones';
import type { StyleOptionRow } from '../../../constants/styleOptions';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
let phone = false;
vi.mock('../../../lib/useMediaQuery', () => ({ useMediaQuery: () => phone }));

// seen-figure-measures-on-thobe-task.md, item 5: pressing a preference's button opens a list of its options under it
// -- not its part's window. Choosing saves and closes it.
beforeEach(() => { phone = false; });
afterEach(cleanup);

const PARTS = ['neck', 'chest', 'sleeve', 'closure', 'cutting'] as const;
const OWN: StyleOptionRow = { group_key: 'collarType', option_key: 'c_mine', kind: 'custom', label_ar: 'رقبة المحل', label_en: null, label_ur: null, image_url: 'https://example.test/mine.png', sort: 5, hidden: false } as StyleOptionRow;
const onChoose = vi.fn();
function Harness({ start = {}, rows = [], readOnly = false }: { start?: Record<string, string>; rows?: StyleOptionRow[]; readOnly?: boolean }) {
  const [values, setValues] = useState<Record<string, string>>(start);
  const prefs = usePrefButtons(values, PARTS, rows);
  return (
    <div id="page">
      <button type="button">elsewhere</button>
      <PrefCards width={150} prefs={prefs} hidden={0} more={null} onAll={() => undefined}
        onChoose={readOnly ? undefined : (group, value) => { onChoose(group, value); setValues((v) => ({ ...v, [group]: value })); }}
        cards={prefs.map((p, i) => ({ key: p.group, side: STYLE_ANCHORS[p.group].side, x: STYLE_ANCHORS[p.group].side === 'R' ? 600 : 0, y: i * 50 }))} />
    </div>
  );
}
const button = (group: string) => document.querySelector<HTMLButtonElement>(`[data-callout="${group}"]`)!;
const list = () => screen.queryByRole('listbox');
const options = () => screen.getAllByRole('option');
const option = (name: RegExp) => screen.getByRole('option', { name });
const open = async (group: string) => { button(group).focus(); fireEvent.click(button(group)); await waitFor(() => expect(list()).not.toBeNull()); };

describe('a preference\'s list', () => {
  it('opens under its button with its own options, each with its drawing, the chosen one marked, «بدون تحديد» last', async () => {
    render(<Harness start={{ collarType: 'classic' }} />);
    expect(list()).toBeNull();
    expect(button('collarType').getAttribute('aria-haspopup')).toBe('listbox');
    expect(button('collarType').getAttribute('aria-expanded')).toBe('false');
    await open('collarType');
    expect(button('collarType').getAttribute('aria-expanded')).toBe('true');
    expect(button('collarType').getAttribute('aria-controls')).toBe(list()!.id);
    expect(screen.queryByRole('dialog')).toBeNull();
    const names = options().map((o) => o.textContent);
    expect(names.slice(0, -1).every((n) => n!.startsWith('measurements.style.collarType.'))).toBe(true);
    expect(names[names.length - 1]).toBe('measurements.style_tap.unset');
    for (const o of options().slice(0, -1)) expect(o.querySelector('svg')).not.toBeNull();
    expect(options().filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.textContent)).toEqual(['measurements.style.collarType.classic']);
    // The page's own box would cut it: it is on <body>.
    expect(document.getElementById('page')!.contains(list())).toBe(false);
  });

  it('a choice is saved, the list closes, the button takes the value and the focus', async () => {
    render(<Harness />);
    expect(button('collarType').textContent).toContain('measurements.style_tap.choose');
    await open('collarType');
    fireEvent.click(option(/\.mandarin$/));
    expect(onChoose).toHaveBeenLastCalledWith('collarType', 'mandarin');
    expect(list()).toBeNull();
    expect(button('collarType').textContent).toContain('measurements.style.collarType.mandarin');
    await waitFor(() => expect(document.activeElement).toBe(button('collarType')));
  });

  it('«بدون تحديد» takes the choice back: the button says «اختر» again', async () => {
    render(<Harness start={{ collarType: 'classic' }} />);
    await open('collarType');
    fireEvent.click(option(/unset/));
    expect(onChoose).toHaveBeenLastCalledWith('collarType', '');
    expect(button('collarType').textContent).toContain('measurements.style_tap.choose');
  });

  it('the shop\'s own option, by its name and its picture', async () => {
    render(<Harness rows={[OWN]} />);
    await open('collarType');
    const own = option(/رقبة المحل/);
    expect(own.querySelector('img')!.getAttribute('src')).toBe('https://example.test/mine.png');
    fireEvent.click(own);
    expect(onChoose).toHaveBeenLastCalledWith('collarType', 'c_mine');
    expect(button('collarType').querySelector('img')).not.toBeNull();
  });

  it('Esc closes it and gives the focus back; nothing under it hears the Esc', async () => {
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    render(<Harness />);
    await open('pocketShape');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(list()).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(button('pocketShape')));
    expect(heard).not.toHaveBeenCalled();
    document.removeEventListener('keydown', heard);
  });

  it('↑ ↓ Home End go between the options; it opens on the chosen one, or the first', async () => {
    render(<Harness start={{ collarType: 'mandarin' }} />);
    await open('collarType');
    await waitFor(() => expect(document.activeElement).toBe(option(/\.mandarin$/)));
    const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });
    const at = () => options().indexOf(document.activeElement as HTMLElement);
    key('Home'); expect(at()).toBe(0);
    key('ArrowUp'); expect(at()).toBe(options().length - 1);
    key('ArrowDown'); expect(at()).toBe(0);
    key('ArrowDown'); expect(at()).toBe(1);
    key('End'); expect(at()).toBe(options().length - 1);
  });

  it('one list at a time; its own button closes it; a press outside and a change of the window\'s size too', async () => {
    render(<Harness />);
    await open('collarType');
    const first = list()!.id;
    fireEvent.pointerDown(button('pocketShape'));
    fireEvent.click(button('pocketShape'));
    expect(screen.getAllByRole('listbox')).toHaveLength(1);
    expect(list()!.id === first && button('collarType').getAttribute('aria-expanded') === 'true').toBe(false);
    fireEvent.pointerDown(button('pocketShape'));
    fireEvent.click(button('pocketShape'));
    expect(list()).toBeNull();
    await open('collarType');
    fireEvent.pointerDown(screen.getByText('elsewhere'));
    expect(list()).toBeNull();
    await open('collarType');
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(list()).toBeNull();
  });

  it('who may only look sees the buttons and their values; none opens', () => {
    render(<Harness readOnly start={{ collarType: 'classic' }} />);
    expect(document.querySelectorAll('[data-callout]')).toHaveLength(13);
    expect(button('collarType').textContent).toContain('measurements.style.collarType.classic');
    fireEvent.click(button('collarType'));
    expect(list()).toBeNull();
    expect(button('collarType').hasAttribute('aria-haspopup')).toBe(false);
  });

  it('on a phone it is a sheet from the bottom, the same options, 48px each', async () => {
    phone = true;
    render(<Harness start={{ collarType: 'classic' }} />);
    await open('collarType');
    const sheet = document.querySelector('[data-sheet]')!;
    expect(sheet.contains(list())).toBe(true);
    expect(sheet.querySelector('[data-sheet-handle]')).not.toBeNull();
    for (const o of options()) expect(o.className).toContain('min-h-12');
    fireEvent.click(option(/\.mandarin$/));
    expect(onChoose).toHaveBeenLastCalledWith('collarType', 'mandarin');
    await waitFor(() => expect(list()).toBeNull());
    expect(button('collarType').textContent).toContain('measurements.style.collarType.mandarin');
  });
});

describe('menuPlace (where the list goes)', () => {
  const view = { w: 1366, h: 657 };
  const anchor = (left: number, top: number) => ({ left, top, bottom: top + 44 });
  it('under the button, from its left edge', () => {
    expect(menuPlace(anchor(500, 250), { w: 176, h: 220 }, view)).toMatchObject({ left: 500, top: 298 });
  });
  it('over it when there is no room under it: the last button of a column', () => {
    expect(menuPlace(anchor(500, 560), { w: 176, h: 260 }, view)).toMatchObject({ left: 500, top: 560 - 4 - 260 });
  });
  it('never off the window, and one longer than both sides is cut to the larger and scrolls', () => {
    for (const left of [-20, 2, 700, 1300, 1400]) for (const top of [0, 100, 300, 600]) for (const h of [120, 300, 900]) {
      const at = menuPlace(anchor(left, top), { w: 176, h }, view);
      const height = Math.min(h, at.maxHeight);
      expect(at.left).toBeGreaterThanOrEqual(8); expect(at.left + 176).toBeLessThanOrEqual(view.w - 8);
      expect(at.top).toBeGreaterThanOrEqual(8); expect(at.top + height).toBeLessThanOrEqual(view.h - 8);
      // Never over its own button.
      expect(at.top >= top + 44 || at.top + height <= top).toBe(true);
    }
  });
});
