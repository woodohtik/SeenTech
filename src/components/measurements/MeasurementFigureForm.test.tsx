// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import MeasurementFigureForm from './MeasurementFigureForm';
import { rectsOverlap } from './figureLayout';
import { resolveMeasurementTemplate, type TemplateRow } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';
import ar from '../../i18n/locales/ar.json';

const name = (k: keyof typeof ar.measurements.part_label) => ar.measurements.part_label[k];

vi.mock('react-i18next', async () => {
  // A measurement's name is its real Arabic one (the boxes are sized by it); the rest, its key.
  const ar = (await import('../../i18n/locales/ar.json')).default as Record<string, unknown>;
  const find = (k: string) => k.split('.').reduce<unknown>((o, part) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[part] : undefined), ar);
  const t = (k: string, o?: Record<string, unknown>) => {
    if (/^measurements\.(part_label|library)\./.test(k) && typeof find(k) === 'string') return find(k) as string;
    return o?.name !== undefined ? `${k}:${o.name}` : o?.count !== undefined ? `${k}:${o.count}` : k;
  };
  return { useTranslation: () => ({ t, i18n: { language: 'ar', dir: () => 'rtl' } }) };
});

// seen-measurement-templates-task.md, phase 4b: the figure view -- the
// drawing is the screen; each field on the part it measures.
afterEach(cleanup);

const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});

function Harness({ template, layoutWidth, start = {}, onValues, readOnly }: {
  template?: ReturnType<typeof resolveMeasurementTemplate>; layoutWidth?: number; start?: Measurements; onValues?: (v: Measurements) => void; readOnly?: boolean;
}) {
  const [values, setValues] = useState<Measurements>(start);
  return (
    <MeasurementFigureForm
      values={values}
      onChange={(v) => { setValues(v); onValues?.(v); }}
      measurementUnit="cm"
      template={template ?? resolveMeasurementTemplate([], 'thobe')}
      layoutWidth={layoutWidth}
      readOnly={readOnly}
    />
  );
}

describe('MeasurementFigureForm on a phone', () => {
  it('a number per basic measurement on the drawing; pressing one opens it in the bar', () => {
    let last: Measurements = {};
    const { container } = render(<Harness layoutWidth={390} onValues={(v) => { last = v; }} />);
    const numbers = container.querySelectorAll('[data-figure-layout="phone"] button[aria-pressed]');
    expect(numbers).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: name('chest') }));
    const input = screen.getByRole('textbox', { name: name('chest') }) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: '110' } });
    expect(last).toEqual({ chest: 110 });
  });

  it('«التالي» goes to the next measurement in the template\'s order', () => {
    render(<Harness layoutWidth={390} />);
    fireEvent.click(screen.getByRole('button', { name: name('length') }));
    fireEvent.click(screen.getByRole('button', { name: 'measurements.figure_next' }));
    expect(screen.getByRole('textbox', { name: name('shoulder') })).toBeTruthy();
  });

  it('a number with a value shows it', () => {
    render(<Harness layoutWidth={390} start={{ chest: 110 }} />);
    expect(screen.getByRole('button', { name: name('chest') }).textContent).toContain('110');
  });
});

// seen-figure-template-thobe-redesign-task.md, phases 2 and 6: from 640px
// each measurement's box sits on the thobe itself.
const chipRects = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-figure-chip]')].map((c) => {
  const w = parseFloat(c.style.width); const h = parseFloat(c.style.minHeight);
  return { key: c.dataset.field!, x: parseFloat(c.style.left) - w / 2, y: parseFloat(c.style.top) - h / 2, w, h };
});

describe('MeasurementFigureForm from 640px: the boxes on the thobe', () => {
  for (const width of [640, 800]) {
    it(`all sixteen on and five library ones added (${width}px): each box inside the drawing, none on another`, () => {
      const template = resolveMeasurementTemplate(
        [
          // The seven others turned on too (they are off by default now): 21 boxes, as before.
          ...['sleeveCuff', 'sleeveTopWidth', 'sleeveHem', 'cuffWidth', 'waist', 'bottomHem', 'neckFold'].map((k, i) => row({ field_key: k, kind: 'builtin', sort: 10 + i, hidden: false, column_side: i < 4 ? 'start' : 'end' })),
          ...['shoulderDropRight', 'armhole', 'neckFront', 'pocketDrop', 'jabzorLength'].map((k, i) => row({ field_key: k, kind: 'library', sort: 17 + i })),
        ], 'thobe');
      const { container } = render(<Harness template={template} layoutWidth={width} />);
      const rects = chipRects(container);
      expect(rects).toHaveLength(21);
      const board = container.querySelector<HTMLElement>('[data-figure-layout="wide"]')!;
      const bw = parseFloat(board.style.width); const bh = parseFloat(board.style.height);
      for (const r of rects) {
        expect(r.x, r.key).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w, r.key).toBeLessThanOrEqual(bw + 0.01);
        expect(r.y + r.h, r.key).toBeLessThanOrEqual(bh + 0.01);
      }
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(rectsOverlap(rects[i], rects[j]), `${rects[i].key} / ${rects[j].key}`).toBe(false);
    });
  }

  it("the boxes in the page in the template's order (Tab), and Enter goes to the next", () => {
    const { container } = render(<Harness layoutWidth={800} />);
    const order = [...container.querySelectorAll<HTMLElement>('[data-figure-chip]')].map((c) => c.dataset.field);
    expect(order.slice(0, 4)).toEqual(['length', 'shoulder', 'sleeve', 'chest']);
    const length = screen.getByRole('textbox', { name: name('length') });
    length.focus();
    fireEvent.keyDown(length, { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: name('shoulder') }));
  });

  // seen-measurements-default-view-fields-style-on-order-task.md: a measurement the shop
  // has off is not on the drawing (its value is kept and listed under «مقاسات قديمة»).
  it('a measurement turned off is not on the thobe, even with a value', () => {
    const { container } = render(<Harness layoutWidth={800} start={{ waist: 80 }} />);
    const fields = [...container.querySelectorAll<HTMLElement>('[data-figure-chip]')].map((c) => c.dataset.field);
    expect(fields).not.toContain('waist');
    expect(fields).toContain('length');
    expect(screen.queryByRole('button', { name: /measurements.advanced_show|measurements.advanced_hide/ })).toBeNull();
  });

  it("the active one's description and note under the drawing; the note is kept", () => {
    let last: Measurements = {};
    render(<Harness layoutWidth={800} onValues={(v) => { last = v; }} />);
    fireEvent.focus(screen.getByRole('textbox', { name: name('chest') }));
    expect(screen.getByText('measurements.part_hint.chest')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: `measurements.field_note_label:${name('chest')}` }), { target: { value: 'ضيق' } });
    expect(last).toMatchObject({ fieldNotes: { chest: 'ضيق' } });
  });

  it("a shop's own measurement with no place on the drawing goes under it, in «مقاسات إضافية»", () => {
    const template = resolveMeasurementTemplate([row({ field_key: 'c_tk1abc', kind: 'custom', label_ar: 'طول التكة', sort: 17 })], 'thobe');
    render(<Harness template={template} layoutWidth={1000} />);
    expect(screen.getByRole('region', { name: 'measurements.figure_extra' }).textContent).toContain('طول التكة');
  });

  it('read only: the values on their places, no field to type in', () => {
    const { container } = render(<Harness layoutWidth={1000} readOnly start={{ chest: 110 }} />);
    expect(container.querySelector('[data-figure-chip][data-field="chest"]')?.textContent).toContain('110');
    expect(container.querySelector('[data-figure-chip] input')).toBeNull();
  });
});

// seen-piece-measure-views-restore-task.md: a piece's page names the height the thobe may take.
describe('maxBoardHeight: the wide thobe is drawn no taller than its room', () => {
  const boardWidth = (over: Partial<React.ComponentProps<typeof MeasurementFigureForm>>) => {
    const { container } = render(
      <MeasurementFigureForm values={{}} onChange={() => undefined} measurementUnit="cm" template={resolveMeasurementTemplate([], 'thobe')} layoutWidth={1000} {...over} />,
    );
    return parseFloat(container.querySelector<HTMLElement>('[data-figure-layout="wide"]')!.style.width);
  };

  it('left out: up to 800 wide, as on the customer\'s page', () => {
    expect(boardWidth({})).toBe(800);
  });

  it('a short room: down to the 640px that keeps the boxes apart, and no narrower', () => {
    expect(boardWidth({ maxBoardHeight: 300 })).toBe(640);
    expect(boardWidth({ maxBoardHeight: 0 })).toBe(640);
  });

  it('a tall room: the thobe is as wide as it was', () => {
    expect(boardWidth({ maxBoardHeight: 2000 })).toBe(800);
  });
});
