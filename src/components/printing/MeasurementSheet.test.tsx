// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import MeasurementSheet from './MeasurementSheet';
import { buildMeasurementSheet } from './measurementSheetData';
import { resolveMeasurementTemplate } from '../../constants/measurementTemplate';
import { resolveStyleOptions } from '../../constants/styleOptions';
import ar from '../../i18n/locales/ar.json';
import en from '../../i18n/locales/en.json';

// seen-measurement-templates-task.md, phase 6: two A4 pages; a filled sheet
// carries the values and ticks the chosen option, a blank one has lines.
afterEach(cleanup);
const sheet = (kind: 'blank' | 'filled') => buildMeasurementSheet({
  kind, set: 'thobe', template: resolveMeasurementTemplate([], 'thobe'), groups: resolveStyleOptions([]),
  values: { length: 140, closureType: 'snaps', fieldNotes: { length: 'قصير' } }, unit: 'cm',
  dicts: { ar, second: en }, secondLang: 'en', shopName: 'محل', logoUrl: null, customerName: 'أحمد', orderNumber: 7, date: new Date('2026-11-30'),
});

it('filled: two pages, the value and note, the chosen option ticked, both names', () => {
  const { container } = render(<MeasurementSheet data={sheet('filled')} />);
  expect(container.querySelectorAll('[data-sheet-page]')).toHaveLength(2);
  const length = container.querySelector('[data-field="length"]')!;
  expect(length.textContent).toContain('140');
  expect(length.textContent).toContain('قصير');
  expect(length.textContent).toContain(en.measurements.length);
  expect(container.querySelector('[data-option="closureType.snaps"]')!.getAttribute('data-chosen')).toBe('true');
  expect(container.querySelectorAll('[data-chosen]')).toHaveLength(1);
});

it('blank: no values, nothing ticked, no customer', () => {
  const { container } = render(<MeasurementSheet data={sheet('blank')} />);
  expect(container.querySelector('[data-field="length"]')!.textContent).not.toContain('140');
  expect(container.querySelectorAll('[data-chosen]')).toHaveLength(0);
  expect(container.textContent).not.toContain('أحمد');
});
