// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import MeasurementDataForm from './MeasurementDataForm';
import { resolveMeasurementTemplate, type TemplateRow } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : o?.count !== undefined ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-measurement-templates-task.md, phase 3: the data view -- fields only,
// in the template's order, the fastest by keyboard.
afterEach(cleanup);

const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});

function Harness({ template, start = {}, onValues }: { template?: ReturnType<typeof resolveMeasurementTemplate>; start?: Measurements; onValues?: (v: Measurements) => void }) {
  const [values, setValues] = useState<Measurements>(start);
  return (
    <MeasurementDataForm
      values={values}
      onChange={(v) => { setValues(v); onValues?.(v); }}
      measurementUnit="cm"
      template={template ?? resolveMeasurementTemplate([], 'thobe')}
      showNotes
    />
  );
}

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`)) as HTMLInputElement;

describe('MeasurementDataForm', () => {
  // seen-measurements-default-view-fields-style-on-order-task.md: the seven others are off,
  // and there is no «مقاسات متقدمة» button; one the shop turns on is shown like the rest.
  it("today's nine basic measurements in the founder's order, no «مقاسات متقدمة» button", () => {
    render(<Harness />);
    // The value fields (the notes are text fields too).
    const values = [...document.querySelectorAll('input[inputmode="decimal"]')] as HTMLInputElement[];
    expect(values.map((i) => i.labels?.[0]?.textContent)).toEqual(
      ['length', 'shoulder', 'sleeve', 'chest', 'neck', 'handWidth', 'midSleeveWidth', 'cuffLength', 'bottomWidth'].map((k) => `measurements.part_label.${k}`));
    expect(screen.queryByLabelText(/^measurements.part_label.neckFold/)).toBeNull();
    expect(screen.queryByRole('button', { name: /measurements.advanced_show/ })).toBeNull();
  });

  it('a measurement the shop turned on is shown with the others', () => {
    render(<Harness template={resolveMeasurementTemplate([row({ field_key: 'neckFold', kind: 'builtin', sort: 16, hidden: false })], 'thobe')} />);
    expect(field('measurements.part_label.neckFold')).toBeTruthy();
  });

  it('a value is stored in cm where it always was; a library one in measurements.custom', () => {
    let last: Measurements = {};
    const template = resolveMeasurementTemplate([row({ field_key: 'armhole', kind: 'library', sort: 17 })], 'thobe');
    render(<Harness template={template} onValues={(v) => { last = v; }} />);
    fireEvent.change(field('measurements.part_label.chest'), { target: { value: '110' } });
    fireEvent.change(field('measurements.library.armhole'), { target: { value: '24.5' } });
    expect(last).toEqual({ chest: 110, custom: { armhole: 24.5 } });
  });

  it('Enter goes to the next field in the template\'s order', () => {
    render(<Harness />);
    const length = field('measurements.part_label.length');
    length.focus();
    fireEvent.keyDown(length, { key: 'Enter' });
    expect(document.activeElement).toBe(field('measurements.part_label.shoulder'));
  });

  it('a required field carries a star and aria-required', () => {
    const template = resolveMeasurementTemplate([row({ field_key: 'chest', kind: 'builtin', sort: 4, required: true, column_side: 'start' })], 'thobe');
    render(<Harness template={template} />);
    expect(field('measurements.part_label.chest').getAttribute('aria-required')).toBe('true');
  });

  it('the shop\'s own measurement, by its name; a hidden one is not entered but its value stays', () => {
    let last: Measurements = {};
    const template = resolveMeasurementTemplate([
      row({ field_key: 'c_tk1abc', kind: 'custom', label_ar: 'طول التكة', sort: 17 }),
      row({ field_key: 'neck', kind: 'builtin', sort: 5, hidden: true }),
    ], 'thobe');
    render(<Harness template={template} start={{ neck: 40 }} onValues={(v) => { last = v; }} />);
    expect(screen.queryByLabelText(/^measurements.part_label.neck$/)).toBeNull();
    fireEvent.change(field('طول التكة'), { target: { value: '5' } });
    expect(last).toEqual({ neck: 40, custom: { c_tk1abc: 5 } });
  });
});
