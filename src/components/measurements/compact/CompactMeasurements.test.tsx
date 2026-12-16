// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CompactMeasurements } from './CompactMeasurements';
import { CARD, chipBox, FIT } from './compactFit';
import { resolveMeasurementTemplate, type TemplateRow, type TemplateView } from '../../../constants/measurementTemplate';
import type { Measurements } from '../../../types';
import type { FigureStyleZones } from '../ThobeStyleZones';

vi.mock('react-i18next', async () => {
  // A measurement's name is its real Arabic one; the rest, its key with what it was given.
  const ar = (await import('../../../i18n/locales/ar.json')).default as Record<string, unknown>;
  const find = (k: string) => k.split('.').reduce<unknown>((o, part) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[part] : undefined), ar);
  const t = (k: string, o?: Record<string, unknown>) => {
    if (/^measurements\.(part_label|library)\./.test(k) && typeof find(k) === 'string') return find(k) as string;
    return o ? `${k}:${Object.values(o).join(',')}` : k;
  };
  return { useTranslation: () => ({ t, i18n: { language: 'ar', dir: () => 'rtl' } }) };
});

// seen-piece-measure-fit-screen-task.md, phase 2: a piece's measurements in a box that never scrolls. The three
// views of the same values; nine at a time only when the box cannot hold them all.
afterEach(cleanup);

const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});
const NINE = resolveMeasurementTemplate([], 'thobe');
// The shop turned on the thobe's other seven.
const SIXTEEN = resolveMeasurementTemplate(
  ['sleeveCuff', 'sleeveTopWidth', 'sleeveHem', 'cuffWidth', 'waist', 'bottomHem', 'neckFold'].map((field_key, i) => row({ field_key, kind: 'builtin', sort: 10 + i, column_side: i < 4 ? 'start' : 'end' })),
  'thobe',
);
const DRESS = resolveMeasurementTemplate([], 'womens');

function Harness({ template = NINE, view, w, h, start = {}, onValues, invalid, dress = false, zones, around }: {
  template?: ReturnType<typeof resolveMeasurementTemplate>; view: TemplateView; w: number; h: number; start?: Measurements;
  onValues?: (v: Measurements) => void; invalid?: ReadonlySet<string>; dress?: boolean; zones?: FigureStyleZones;
  around?: React.ComponentProps<typeof CompactMeasurements>['around'];
}) {
  const [values, setValues] = useState<Measurements>(start);
  return (
    <CompactMeasurements dress={dress} template={template} view={view} values={values} measurementUnit="cm" invalid={invalid} styleZones={zones} around={around}
      onChange={(v) => { setValues(v); onValues?.(v); }} box={{ w, h }} />
  );
}
const root = () => document.querySelector('[data-measurement-view]')!;
const fields = () => [...document.querySelectorAll<HTMLInputElement>('[data-fit-stage] input')];
const shown = () => fields().map((f) => f.id.replace('mfit-', ''));
const pager = () => [...document.querySelectorAll<HTMLButtonElement>('[data-fit-pager] button')];
const cols = (el: Element) => Number(/repeat\((\d+)/.exec((el as HTMLElement).style.gridTemplateColumns)![1]);
const input = (key: string) => document.getElementById(`mfit-${key}`) as HTMLInputElement;

describe('the box never scrolls', () => {
  it('the stage cuts what would leave it and has no scroll of its own, in the three views', () => {
    for (const view of ['data', 'figure', 'data_drawing'] as const) {
      cleanup();
      render(<Harness view={view} w={752} h={448} />);
      const stage = document.querySelector('[data-fit-stage]')!;
      expect(stage.className).toContain('overflow-hidden');
      expect(document.querySelector('[class*="overflow-y-auto"], [class*="overflow-auto"], [class*="overflow-scroll"]')).toBeNull();
      expect(root().getAttribute('data-measurement-view')).toBe(view);
    }
  });

  it('the unit is said once, over the measurements', () => {
    render(<Harness view="data" w={752} h={448} />);
    expect(screen.getByText('measurements.figure_unit:measurements.unit_cm')).toBeTruthy();
  });
});

describe('«بيانات»', () => {
  it('a laptop: the nine in two columns of one-line measurements, all on screen, no pager', () => {
    render(<Harness view="data" w={752} h={448} />);
    const grid = document.querySelector('[data-fit-layout="grid"]')!;
    expect(cols(grid)).toBe(2);
    expect(fields()).toHaveLength(9);
    expect(root().getAttribute('data-fit-pages')).toBe('1');
    expect(pager()).toHaveLength(0);
    // One line: the number, the name beside its field, the unit, the note's icon.
    const line = grid.querySelector('[data-field="length"]')!;
    expect(line.querySelector('[data-fit-beside]')!.textContent).toBe('الطول');
    // Its number is read at 14px here: nothing of a line is small.
    expect(line.querySelector('span')!.textContent).toBe('1');
    expect(line.querySelector('[data-fit-small]')).toBeNull();
    expect(line.querySelector('[data-note-button]')).toBeTruthy();
    // 48px at the least; bigger in a taller row (ت4).
    expect(line.querySelector('input')!.className).toMatch(/\bh-1[24]\b/);
  });

  // seen-full-live-test-2026-12-13-task.md, ت4: the nine took the top third and the rest of the box was empty.
  it('the rows fill the box\'s height, spread over it, the fields bigger', () => {
    render(<Harness view="data" w={1000} h={494} />);
    const grid = document.querySelector<HTMLElement>('[data-fit-layout="grid"]')!;
    // Two columns of five: five rows and their gaps take the whole box.
    const row = parseFloat(grid.style.gridAutoRows);
    expect(5 * row + 4 * FIT.gap).toBeGreaterThan(494 - 5);
    expect(grid.style.alignContent).toBe('space-evenly');
    expect(grid.className).toContain('h-full');
    expect(input('length').className).toContain('h-14');
  });

  it('a wide screen: three columns', () => {
    render(<Harness view="data" w={1259} h={736} />);
    expect(cols(document.querySelector('[data-fit-layout="grid"]')!)).toBe(3);
  });

  it('a phone: the name over the field, three columns of the nine', () => {
    render(<Harness view="data" w={341} h={361} />);
    const grid = document.querySelector('[data-fit-layout="grid"]')!;
    expect(cols(grid)).toBe(3);
    expect(grid.querySelector('[data-fit-beside]')).toBeNull();
    expect(fields()).toHaveLength(9);
    expect(grid.querySelector('[data-field="chest"] label')!.textContent).toBe('4. وسع الصدر');
  });

  it('sixteen on a laptop are all on screen; on a phone they are shown nine, then seven', () => {
    render(<Harness view="data" w={752} h={448} template={SIXTEEN} />);
    expect(fields()).toHaveLength(16);
    expect(pager()).toHaveLength(0);
    cleanup();
    render(<Harness view="data" w={341} h={345} template={SIXTEEN} />);
    expect(root().getAttribute('data-fit-pages')).toBe('2');
    expect(pager().map((b) => b.textContent)).toEqual(['orders.fit.page_range:1,9', 'orders.fit.page_range:10,16']);
    expect(pager().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(fields()).toHaveLength(9);
    fireEvent.click(pager()[1]);
    expect(fields()).toHaveLength(7);
    expect(pager().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(document.querySelector('[data-fit-stage]')!.className).toContain('overflow-hidden');
  });
});

describe('typing, Enter and the required mark are the customer page\'s', () => {
  it('a typed figure is the customer\'s measurement, in centimetres', () => {
    const onValues = vi.fn();
    render(<Harness view="data" w={752} h={448} onValues={onValues} />);
    fireEvent.focus(input('length'));
    fireEvent.change(input('length'), { target: { value: '148' } });
    fireEvent.blur(input('length'));
    expect(onValues.mock.calls.at(-1)![0]).toMatchObject({ length: 148 });
  });

  it('a switch of view shows the same values', () => {
    const { rerender } = render(<Harness view="data" w={752} h={448} start={{ length: 148, chest: 60 } as Measurements} />);
    expect(input('length').value).toBe('148');
    for (const view of ['figure', 'data_drawing'] as const) {
      rerender(<Harness view={view} w={752} h={448} start={{ length: 148, chest: 60 } as Measurements} />);
      expect(input('length').value).toBe('148');
      expect(input('chest').value).toBe('60');
    }
  });

  it('Enter on the last field of the first nine shows the next ones and goes to their first', async () => {
    render(<Harness view="data" w={341} h={345} template={SIXTEEN} />);
    const first = shown();
    const last = input(first[8]);
    last.focus();
    fireEvent.keyDown(last, { key: 'Enter' });
    await act(async () => { await Promise.resolve(); });
    expect(pager()[1].getAttribute('aria-pressed')).toBe('true');
    expect(shown()).toHaveLength(7);
    expect(document.activeElement).toBe(fields()[0]);
  });

  it('a required measurement left empty on the second page: that page is shown and its field marked', async () => {
    const key = SIXTEEN.filter((f) => f.slot > 0)[12].key;
    const { rerender } = render(<Harness view="data" w={341} h={345} template={SIXTEEN} />);
    expect(shown()).not.toContain(key);
    rerender(<Harness view="data" w={341} h={345} template={SIXTEEN} invalid={new Set([key])} />);
    await act(async () => { await Promise.resolve(); });
    expect(shown()).toContain(key);
    expect(input(key).getAttribute('aria-invalid')).toBe('true');
    expect(input(key).className).toContain('border-danger');
  });
});

describe('a measurement\'s note is behind its icon (question 1)', () => {
  it('the icon opens a small box; what is written is the measurement\'s note, and the icon is coloured', () => {
    const onValues = vi.fn();
    render(<Harness view="data" w={752} h={448} onValues={onValues} />);
    // No note line under any field.
    expect(document.querySelector('[data-fit-stage] textarea')).toBeNull();
    const icon = document.querySelector<HTMLElement>('[data-field="chest"] [data-note-button]')!;
    expect(icon.hasAttribute('data-has-note')).toBe(false);
    fireEvent.click(icon);
    const box = screen.getByRole('dialog', { name: 'measurements.note_title:وسع الصدر' });
    fireEvent.change(box.querySelector('textarea')!, { target: { value: 'واسع شوي' } });
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(JSON.stringify(onValues.mock.calls.at(-1)![0])).toContain('واسع شوي');
    const after = document.querySelector<HTMLElement>('[data-field="chest"] [data-note-button]')!;
    expect(after.hasAttribute('data-has-note')).toBe(true);
    // The text is read on hover.
    expect(after.getAttribute('title')).toBe('واسع شوي');
  });

  it('Esc closes the box only: the key does not reach the page under it', () => {
    const onPageKey = vi.fn();
    window.addEventListener('keydown', onPageKey);
    render(<Harness view="data" w={752} h={448} />);
    fireEvent.click(document.querySelector('[data-field="length"] [data-note-button]')!);
    fireEvent.keyDown(screen.getByRole('dialog').querySelector('textarea')!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onPageKey).not.toHaveBeenCalled();
    window.removeEventListener('keydown', onPageKey);
  });

  it('a press outside the box closes it', () => {
    render(<Harness view="data" w={752} h={448} />);
    fireEvent.click(document.querySelector('[data-field="length"] [data-note-button]')!);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('«بيانات ورسم»', () => {
  it('a wide box: the drawing between the template\'s two sides, each a column of fields of its own', () => {
    render(<Harness view="data_drawing" w={1259} h={736} />);
    const layout = document.querySelector('[data-fit-layout="beside"]')!;
    const sides = [...layout.querySelectorAll('[data-layout-column]')];
    expect(sides).toHaveLength(2);
    const start = NINE.filter((f) => f.slot > 0 && f.column === 'start').map((f) => f.key);
    expect([...sides[0].querySelectorAll('input')].map((i) => i.id.replace('mfit-', ''))).toEqual(start);
    expect(sides[0].querySelectorAll('input').length + sides[1].querySelectorAll('input').length).toBe(9);
    expect(layout.querySelector('[data-fit-drawing]')).toBeTruthy();
    // The fields keep the template's order for Tab and Enter.
    expect(shown()).toEqual(NINE.filter((f) => f.slot > 0).map((f) => f.key));
  });

  it('a laptop: the names go over the fields, and the drawing stays beside them', () => {
    render(<Harness view="data_drawing" w={752} h={448} />);
    const layout = document.querySelector('[data-fit-layout="beside"]')!;
    expect(layout.querySelector('[data-fit-beside]')).toBeNull();
    expect(fields()).toHaveLength(9);
  });

  it('a phone: the drawing above, the measurements under it', () => {
    render(<Harness view="data_drawing" w={341} h={361} />);
    const layout = document.querySelector('[data-fit-layout="stack"]')!;
    expect(layout.firstElementChild!.hasAttribute('data-fit-drawing')).toBe(true);
    expect(fields()).toHaveLength(9);
    expect(pager()).toHaveLength(0);
  });

  it('pressing a part of the drawn thobe opens its preferences', () => {
    const onPick = vi.fn();
    const zones: FigureStyleZones = { values: {}, parts: ['neck', 'chest'], counts: {}, active: null, panelId: 'win', onPick, styleRows: [] };
    render(<Harness view="data_drawing" w={1259} h={736} zones={zones} />);
    fireEvent.click(document.querySelector('[data-fit-drawing] [data-zone="neck"]')!);
    expect(onPick).toHaveBeenCalledWith('neck');
  });
});

describe('«رسومي»', () => {
  const place = (el: Element) => { const s = (el as HTMLElement).style; return { x: parseFloat(s.left), y: parseFloat(s.top), w: parseFloat(s.width), h: parseFloat(s.height) }; };
  const overlap = (a: ReturnType<typeof place>, b: ReturnType<typeof place>) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  const thobe = () => {
    const el = document.querySelector<HTMLElement>('[data-fit-figure] > [style*="left"]')!;
    return place(el);
  };

  it('a box for each measurement on the thobe itself: in the stage, none on another, on a laptop and on a phone', () => {
    for (const [w, h, template, shows] of [[752, 448, NINE, 9], [1420, 782, NINE, 9], [1420, 782, SIXTEEN, 16], [752, 448, SIXTEEN, 9], [344, 477, NINE, 9], [311, 315, NINE, 9]] as const) {
      cleanup();
      render(<Harness view="figure" w={w} h={h} template={template} />);
      const chips = [...document.querySelectorAll('[data-figure-chip]')].map(place);
      expect(chips, `${w}x${h}`).toHaveLength(shows);
      const art = thobe();
      const size = chipBox(art.h);
      for (const c of chips) {
        expect([c.w, c.h]).toEqual([size.w, size.h]);
        expect(c.x).toBeGreaterThanOrEqual(0); expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + c.w).toBeLessThanOrEqual(w); expect(c.y + c.h).toBeLessThanOrEqual(h);
        // Its middle is on the thobe.
        expect(c.x + c.w / 2).toBeGreaterThanOrEqual(art.x - 0.01); expect(c.x + c.w / 2).toBeLessThanOrEqual(art.x + art.w + 0.01);
        expect(c.y + c.h / 2).toBeGreaterThanOrEqual(art.y - 0.01); expect(c.y + c.h / 2).toBeLessThanOrEqual(art.y + art.h + 0.01);
      }
      for (let i = 0; i < chips.length; i++) for (let j = i + 1; j < chips.length; j++) expect(overlap(chips[i], chips[j]), `${w}x${h}`).toBe(false);
    }
  });

  it('sixteen on a phone: nine boxes, then seven', () => {
    render(<Harness view="figure" w={341} h={345} template={SIXTEEN} />);
    expect(root().getAttribute('data-fit-pages')).toBe('2');
    expect(document.querySelectorAll('[data-figure-chip]')).toHaveLength(9);
    fireEvent.click(pager()[1]);
    expect(document.querySelectorAll('[data-figure-chip]')).toHaveLength(7);
  });

  it('the small box: its number and its value; empty, its name in the value\'s place; the whole name is said either way', () => {
    render(<Harness view="figure" w={752} h={448} start={{ length: 150 } as Measurements} invalid={new Set(['shoulder'])} />);
    const chip = (key: string) => document.querySelector<HTMLElement>(`[data-figure-chip][data-field="${key}"]`)!;
    expect(chip('length').hasAttribute('data-small')).toBe(true);
    expect(input('length').value).toBe('150');
    expect(chip('length').textContent!.startsWith(String(NINE.find((f) => f.key === 'length')!.slot))).toBe(true);
    for (const key of ['length', 'shoulder']) {
      const name = chip(key).getAttribute('title')!;
      expect(name).toBeTruthy();
      expect(input(key).getAttribute('aria-label')).toBe(name);
      expect(input(key).getAttribute('placeholder')).toBe(name);
      // The name is not written a second time beside the field.
      expect([...chip(key).querySelectorAll('label span')].some((s) => s.textContent === name)).toBe(false);
    }
    expect(chip('shoulder').className).toContain('border-danger');
    // Open, it is the whole box: the name over the field.
    fireEvent.focus(input('shoulder'));
    expect(chip('shoulder').hasAttribute('data-small')).toBe(false);
    expect(chip('shoulder').querySelector('label')!.textContent).toContain(input('shoulder').getAttribute('aria-label') ?? chip('shoulder').getAttribute('title') ?? '');
    expect(input('shoulder').getAttribute('placeholder')).toBe('—');
  });

  it('a big thobe: the whole box, the name over the value', () => {
    render(<Harness view="figure" w={1420} h={782} />);
    const chip = document.querySelector<HTMLElement>('[data-figure-chip][data-field="length"]')!;
    expect(chip.hasAttribute('data-small')).toBe(false);
    expect(chip.querySelector('label')!.textContent).toContain(chip.getAttribute('title')!);
    expect(input('length').getAttribute('placeholder')).toBe('—');
  });

  it('the box being typed in opens in place, inside the stage, with its whole name and the note\'s icon; it closes when left', () => {
    render(<Harness view="figure" w={341} h={361} />);
    const chip = () => document.querySelector('[data-figure-chip][data-field="bottomWidth"]')!;
    expect(chip().hasAttribute('data-open')).toBe(false);
    expect(chip().querySelector('[data-note-button]')).toBeNull();
    fireEvent.focus(input('bottomWidth'));
    expect(chip().hasAttribute('data-open')).toBe(true);
    const open = place(chip());
    expect(open.w).toBeGreaterThan(FIT.chipW);
    expect(open.x).toBeGreaterThanOrEqual(0); expect(open.x + open.w).toBeLessThanOrEqual(341);
    expect(open.y).toBeGreaterThanOrEqual(0); expect(open.y + open.h).toBeLessThanOrEqual(361);
    expect(chip().querySelector('[data-note-button]')).toBeTruthy();
    // The open field is the page's 48px one.
    expect(input('bottomWidth').className).toContain('h-11');
    fireEvent.blur(chip(), { relatedTarget: document.body });
    expect(chip().hasAttribute('data-open')).toBe(false);
  });

  it('the scissors marks of the thobe\'s parts are on the drawing, and no box sits on one', () => {
    const onPick = vi.fn();
    const zones: FigureStyleZones = { values: {}, parts: ['neck', 'chest', 'sleeve', 'closure', 'cutting'], counts: {}, active: null, panelId: 'win', onPick, styleRows: [] };
    render(<Harness view="figure" w={752} h={448} zones={zones} />);
    const marks = [...document.querySelectorAll<HTMLElement>('[data-fit-figure] [data-mark]')];
    expect(marks).toHaveLength(5);
    fireEvent.click(marks[0]);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('women\'s tailoring: the dress, a box for each of its measurements, no parts', () => {
    render(<Harness view="figure" w={341} h={419} template={DRESS} dress />);
    expect(document.querySelectorAll('[data-figure-chip]')).toHaveLength(DRESS.filter((f) => f.slot > 0).length);
    const art = thobe();
    const chips = [...document.querySelectorAll('[data-figure-chip]')].map(place);
    for (const c of chips) expect(c.x + c.w / 2 >= art.x - 0.01 && c.x + c.w / 2 <= art.x + art.w + 0.01, 'on the dress').toBe(true);
    for (let i = 0; i < chips.length; i++) for (let j = i + 1; j < chips.length; j++) expect(overlap(chips[i], chips[j])).toBe(false);
    expect(document.querySelector('[data-mark]')).toBeNull();
    expect(document.querySelector('[data-zone]')).toBeNull();
  });
});

// The update of 8 December, phase 3-أ: on a computer «رسومي» has no preferences box beside it.
describe('«رسومي» on a computer: the piece\'s preferences around the measurements\' own thobe', () => {
  const PARTS = ['neck', 'chest', 'sleeve', 'closure', 'cutting'] as const;
  const SIX = { collarType: 'classic', collarPadding: 'hard', pocketShape: 'flap', closureType: 'zipper', cuffType: 'round', cuttingType: 'saudi' };
  const zonesOf = (values: Record<string, string>, over: Partial<FigureStyleZones> = {}): FigureStyleZones => ({
    values, parts: [...PARTS], counts: { neck: 2 }, active: null, panelId: 'win', onPick: vi.fn(), styleRows: [], ...over,
  });
  const px = (el: Element, side: 'left' | 'top' | 'width' | 'height') => parseFloat((el as HTMLElement).style[side]);
  const rect = (el: Element) => ({ x: px(el, 'left'), y: px(el, 'top'), w: px(el, 'width'), h: px(el, 'height') });
  const overlap = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const cards = () => [...document.querySelectorAll('[data-callout]')];
  const chips = () => [...document.querySelectorAll('[data-figure-chip]')];

  const NO_LINE = '[data-prefs-arrows], [data-prefs-arrow], [data-arrow-dot], [data-arrow-head], [data-arrow-line]';

  it('a button for each preference, chosen or not, on its side of the thobe; no arrow, no scissors marks; none on a measurement\'s box', () => {
    const onChoose = vi.fn();
    const zones = zonesOf(SIX, { onChoose });
    render(<Harness view="figure" w={1309} h={422} zones={zones} around={{ onAll: vi.fn() }} />);
    expect(cards()).toHaveLength(13);
    expect(cards().filter((c) => c.hasAttribute('data-chosen'))).toHaveLength(6);
    expect(document.querySelector(NO_LINE)).toBeNull();
    expect(document.querySelector('[data-mark]')).toBeNull();
    expect(chips()).toHaveLength(9);
    for (const card of cards()) {
      const box = rect(card);
      expect(box.h).toBe(CARD.h);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(1309);
      expect(box.y + box.h).toBeLessThanOrEqual(422);
      for (const chip of chips()) expect(overlap(box, rect(chip))).toBe(false);
    }
    // A button opens its own list, not its part's window; a measurement's box only takes what is typed.
    fireEvent.click(document.querySelector('[data-callout="collarType"]')!);
    expect(zones.onPick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('option', { name: 'measurements.style.collarType.mandarin' }));
    expect(onChoose).toHaveBeenCalledWith('collarType', 'mandarin');
    fireEvent.focus(input('length'));
    fireEvent.change(input('length'), { target: { value: '150' } });
    expect(zones.onPick).not.toHaveBeenCalled();
    // The thobe itself still opens its part's window.
    fireEvent.click(document.querySelector('[data-fit-figure] [data-zone="neck"]')!);
    expect(zones.onPick).toHaveBeenCalledWith('neck');
  });

  it('the measurements are on the thobe, not in columns beside it, nine and sixteen', () => {
    for (const [template, w, h] of [[NINE, 870, 383], [NINE, 1420, 782], [SIXTEEN, 870, 383]] as const) {
      cleanup();
      render(<Harness template={template} view="figure" w={w} h={h} zones={zonesOf(SIX)} around={{ onAll: vi.fn() }} />);
      const art = rect(document.querySelector<HTMLElement>('[data-fit-figure] > [style*="left"]')!);
      expect(chips()).toHaveLength(9);
      for (const c of chips()) {
        const b = rect(c);
        expect(b.x + b.w / 2).toBeGreaterThanOrEqual(art.x - 0.01); expect(b.x + b.w / 2).toBeLessThanOrEqual(art.x + art.w + 0.01);
      }
      expect(pager()).toHaveLength(template === SIXTEEN ? 2 : 0);
    }
  });

  it('the box\'s top line holds «التفضيلات (العدد)», «عرض كل الخيارات» and «إضافات وتطريز»', () => {
    const onAll = vi.fn();
    render(<Harness view="figure" w={1309} h={422} zones={zonesOf(SIX)} around={{ onAll, extras: <input aria-label="additions" /> }} />);
    const head = document.querySelector('[data-fit-head]')!;
    expect(head.querySelector('[data-prefs-count]')!.getAttribute('data-prefs-count')).toBe('6');
    fireEvent.click(head.querySelector('[data-prefs-all]')!);
    expect(onAll).toHaveBeenCalledTimes(1);
    fireEvent.click(head.querySelector('[data-extras-button]')!);
    expect(screen.getByLabelText('additions')).toBeTruthy();
  });

  it('a change of preference shows on its button at once and moves nothing, and what was typed stays', () => {
    function Changing() {
      const [values, setValues] = useState<Record<string, string>>(SIX);
      return (
        <>
          <button onClick={() => setValues((v) => ({ ...v, shoulderStyle: 'padded' }))}>choose-shoulder</button>
          <Harness view="figure" w={1309} h={422} zones={zonesOf(values)} around={{ onAll: vi.fn() }} />
        </>
      );
    }
    render(<Changing />);
    const before = chips().map((c) => (c as HTMLElement).style.cssText);
    expect(document.querySelector('[data-callout="shoulderStyle"]')!.hasAttribute('data-chosen')).toBe(false);
    fireEvent.focus(input('length'));
    fireEvent.change(input('length'), { target: { value: '150' } });
    fireEvent.click(screen.getByText('choose-shoulder'));
    expect(cards()).toHaveLength(13);
    expect(document.querySelector('[data-callout="shoulderStyle"]')!.hasAttribute('data-chosen')).toBe(true);
    fireEvent.blur(document.querySelector('[data-figure-chip][data-open]')!, { relatedTarget: document.body });
    expect(chips().map((c) => (c as HTMLElement).style.cssText)).toEqual(before);
    expect(document.querySelector('[data-prefs-count]')!.getAttribute('data-prefs-count')).toBe('7');
    expect(input('length').value).toBe('150');
  });

  it('the thobe\'s parts are buttons for the keyboard, and a part\'s window gives the focus back to its button', () => {
    const markRef = vi.fn();
    const zones = zonesOf(SIX, { markRef });
    render(<Harness view="figure" w={1309} h={422} zones={zones} around={{ onAll: vi.fn() }} />);
    const parts = [...document.querySelectorAll<HTMLButtonElement>('[data-prefs-parts] [data-part]')];
    expect(parts.map((b) => b.getAttribute('data-part'))).toEqual([...PARTS]);
    expect(markRef).toHaveBeenCalledWith('neck', parts[0]);
    fireEvent.click(parts[0]);
    expect(zones.onPick).toHaveBeenCalledWith('neck');
  });

  it('a moved box keeps a dashed grey line to a hollow grey point: the only line there is', () => {
    render(<Harness view="figure" w={311} h={315} />);
    const lead = document.querySelector('[data-chip-lead]')!;
    expect(lead).toBeTruthy();
    expect(lead.getAttribute('stroke-dasharray')).toBe('4 3');
    const point = document.querySelector('[data-chip-point]')!;
    expect(point.getAttribute('fill')).not.toBe(point.getAttribute('stroke'));
    expect(point.getAttribute('stroke')).toBe(lead.getAttribute('stroke'));
  });

  it('a phone keeps the scissors marks and has no cards on the measurements\' thobe', () => {
    render(<Harness view="figure" w={366} h={500} zones={zonesOf(SIX)} />);
    expect(document.querySelectorAll('[data-mark]').length).toBeGreaterThan(0);
    expect(cards()).toHaveLength(0);
    expect(document.querySelector('[data-figure-tools]')).toBeNull();
  });

  it('the other two views take no cards and no buttons in the top line, whatever the page gives', () => {
    for (const view of ['data', 'data_drawing'] as const) {
      cleanup();
      render(<Harness view={view} w={900} h={448} zones={zonesOf(SIX)} around={{ onAll: vi.fn(), extras: <input aria-label="additions" /> }} />);
      expect(cards()).toHaveLength(0);
      expect(document.querySelector('[data-figure-tools]')).toBeNull();
    }
  });
});
