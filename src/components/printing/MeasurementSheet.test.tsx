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

it('filled: the thobe with the values on it, the list with the notes, the options ticked, both names', () => {
  const { container } = render(<MeasurementSheet data={sheet('filled')} />);
  // seen-figure-template-thobe-redesign-task.md, phase 4: page one the thobe, two the list, three the options.
  expect(container.querySelectorAll('[data-sheet-page]')).toHaveLength(3);
  expect(container.querySelector('[data-sheet-thobe] [data-figure-chip][data-field="length"]')!.textContent).toContain('140');
  const length = container.querySelector('li[data-field="length"]')!;
  expect(length.textContent).toContain('140');
  expect(length.textContent).toContain('قصير');
  expect(length.textContent).toContain(en.measurements.length);
  expect(container.querySelector('[data-option="closureType.snaps"]')!.getAttribute('data-chosen')).toBe('true');
  expect(container.querySelectorAll('[data-chosen]')).toHaveLength(1);
});

it('blank: no values, nothing ticked, no customer', () => {
  const { container } = render(<MeasurementSheet data={sheet('blank')} />);
  expect(container.querySelector('li[data-field="length"]')!.textContent).not.toContain('140');
  // A blank paper's boxes on the thobe are empty, to write in.
  expect(container.querySelector('[data-sheet-thobe] [data-figure-chip][data-field="length"] output')!.textContent).toBe('');
  expect(container.querySelectorAll('[data-chosen]')).toHaveLength(0);
  expect(container.textContent).not.toContain('أحمد');
});

// seen-thobe-tap-style-prefs-task.md, question 7 and phase 6 item 4.
it('the filled sheet draws the order\'s options on the thobe; neither sheet has parts to press', () => {
  const filled = render(<MeasurementSheet data={sheet('filled')} />).container;
  expect(filled.querySelector('[data-sheet-thobe] [data-closing="snaps"]')).toBeTruthy();
  expect(filled.querySelector('[data-sheet-thobe] [data-zone], [data-sheet-thobe] [data-mark]')).toBeNull();
  cleanup();
  const blank = render(<MeasurementSheet data={sheet('blank')} />).container;
  expect(blank.querySelector('[data-sheet-thobe] [data-style-part]')).toBeNull();
  expect(blank.querySelector('[data-sheet-thobe] [data-zone], [data-sheet-thobe] [data-mark]')).toBeNull();
});
