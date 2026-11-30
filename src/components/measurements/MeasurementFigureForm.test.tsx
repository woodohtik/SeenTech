// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import MeasurementFigureForm from './MeasurementFigureForm';
import { rectsOverlap } from './figureLayout';
import { resolveMeasurementTemplate, type TemplateRow } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : o?.count !== undefined ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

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
      rememberAdvanced={false}
      layoutWidth={layoutWidth}
      readOnly={readOnly}
    />
  );
}

describe('MeasurementFigureForm on a phone', () => {
  it('a number per basic measurement on the drawing; pressing one opens it in the bar', () => {
    let last: Measurements = {};
    render(<Harness layoutWidth={390} onValues={(v) => { last = v; }} />);
    const numbers = screen.getAllByRole('button', { name: /^measurements.part_label\./ });
    expect(numbers).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.part_label.chest' }));
    const input = screen.getByRole('textbox', { name: 'measurements.part_label.chest' }) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: '110' } });
    expect(last).toEqual({ chest: 110 });
  });

  it('«التالي» goes to the next measurement in the template\'s order', () => {
    render(<Harness layoutWidth={390} />);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.part_label.length' }));
    fireEvent.click(screen.getByRole('button', { name: 'measurements.figure_next' }));
    expect(screen.getByRole('textbox', { name: 'measurements.part_label.shoulder' })).toBeTruthy();
  });

  it('a number with a value shows it', () => {
    render(<Harness layoutWidth={390} start={{ chest: 110 }} />);
    expect(screen.getByRole('button', { name: 'measurements.part_label.chest' }).textContent).toContain('110');
  });
});

describe('MeasurementFigureForm from 768px', () => {
  it('every card beside the drawing, none on another -- advanced open, five library ones added', () => {
    const template = resolveMeasurementTemplate(
      ['shoulderDropRight', 'armhole', 'neckFront', 'pocketDrop', 'jabzorLength'].map((k, i) => row({ field_key: k, kind: 'library', sort: 17 + i })), 'thobe');
    const { container } = render(<Harness template={template} layoutWidth={1000} />);
    fireEvent.click(screen.getByRole('button', { name: /measurements.advanced_show/ }));
    const cards = [...container.querySelectorAll<HTMLElement>('[data-figure-card]')];
    expect(cards).toHaveLength(21);
    const rects = cards.map((c) => ({ x: parseFloat(c.style.left), y: parseFloat(c.style.top), w: parseFloat(c.style.width), h: parseFloat(c.style.height) }));
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(rectsOverlap(rects[i], rects[j])).toBe(false);
  });

  it('a shop\'s own measurement with no place on the drawing goes under it, in «مقاسات إضافية»', () => {
    const template = resolveMeasurementTemplate([row({ field_key: 'c_tk1abc', kind: 'custom', label_ar: 'طول التكة', sort: 17 })], 'thobe');
    render(<Harness template={template} layoutWidth={1000} />);
    expect(screen.getByRole('region', { name: 'measurements.figure_extra' }).textContent).toContain('طول التكة');
  });

  it('read only: the values on their places, no field to type in', () => {
    const { container } = render(<Harness layoutWidth={1000} readOnly start={{ chest: 110 }} />);
    expect(container.querySelector('[data-figure-card][data-field="chest"]')?.textContent).toContain('110');
  });
});
