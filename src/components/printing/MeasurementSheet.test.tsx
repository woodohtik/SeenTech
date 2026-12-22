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

it('filled: the thobe with the values on it, the list with the notes, the chosen option, both names', () => {
  const { container } = render(<MeasurementSheet data={sheet('filled')} />);
  // seen-figure-template-thobe-redesign-task.md, phase 4: page one the thobe, two the list;
  // seen-order-sheet-untaxed-invoice-task.md, question 3: the chosen options on page two, no page of every option.
  expect(container.querySelectorAll('[data-sheet-page]')).toHaveLength(2);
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

// seen-order-inline-customer-task.md, item 15: the additions' photos in their card, beside what was written; a card for photos alone.
it('the additions\' card shows their photos, and is there for photos alone', () => {
  const make = (extras: string[]) => buildMeasurementSheet({
    kind: 'filled', set: 'thobe', template: resolveMeasurementTemplate([], 'thobe'), groups: resolveStyleOptions([]),
    values: { length: 140 }, unit: 'cm', extras, extraPhotos: ['https://x/1', 'https://x/2'],
    dicts: { ar, second: en }, secondLang: 'en', shopName: 'محل', logoUrl: null, customerName: 'أحمد', orderNumber: 7, date: new Date('2026-11-30'),
  });
  const { container, unmount } = render(<MeasurementSheet data={make(['جيب'])} />);
  const card = container.querySelector('[data-sheet-extras]')!;
  expect(card.textContent).toContain('جيب');
  expect([...card.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['https://x/1', 'https://x/2']);
  unmount();
  const alone = render(<MeasurementSheet data={make([])} />).container.querySelector('[data-sheet-extras]')!;
  expect(alone.querySelectorAll('img')).toHaveLength(2);
});

// seen-order-sheet-untaxed-invoice-task.md, questions 3 and 4.
it('filled: a card per chosen option (its drawing, the group, the option), on the list\'s page before the notes', () => {
  const data = buildMeasurementSheet({
    kind: 'filled', set: 'thobe', template: resolveMeasurementTemplate([], 'thobe'), groups: resolveStyleOptions([]),
    values: { length: 140, closureType: 'snaps', collarType: 'mandarin', cuttingType: 'saudi' }, unit: 'cm', extras: ['تطريز الاسم'],
    dicts: { ar, second: en }, secondLang: 'en', shopName: 'محل', logoUrl: null, customerName: 'أحمد', orderNumber: 7, date: new Date('2026-11-30'),
  });
  const { container } = render(<MeasurementSheet data={data} />);
  const list = container.querySelector('[data-section="list"]')!;
  const cards = list.querySelectorAll('[data-option]');
  expect([...cards].map((c) => c.getAttribute('data-option'))).toEqual(['collarType.mandarin', 'closureType.snaps', 'cuttingType.saudi']);
  expect(cards[1].textContent).toContain(ar.measurements.style_group.closureType);
  expect(cards[1].textContent).toContain(ar.measurements.style.closureType.snaps);
  expect(list.textContent).toContain(ar.measurement_sheet.selected_options);
  expect(list.querySelector('[data-sheet-extras]')!.textContent).toContain('تطريز الاسم');
  const ids = [...list.querySelectorAll('[data-block]')].map((b) => b.getAttribute('data-block'));
  expect(ids.indexOf('sel-0')).toBeGreaterThan(ids.indexOf('f:length'));
  expect(ids[ids.length - 1]).toBe('notes');
  // Not one option that was not chosen.
  expect(container.textContent).not.toContain(ar.measurements.style.closureType.zipper);
});

it('blank: every option of every group to tick, on its own section', () => {
  const { container } = render(<MeasurementSheet data={sheet('blank')} />);
  const options = container.querySelector('[data-section="options"]')!;
  expect(options.querySelectorAll('[data-option^="closureType."]')).toHaveLength(3);
  expect(options.querySelectorAll('[data-option]').length).toBe(resolveStyleOptions([]).reduce((n, g) => n + g.all.length, 0));
});

it('laid out: each page exactly A4, the section\'s next page with «تابع: … (2 من 2)», the blocks where the layout puts them', () => {
  const data = sheet('blank');
  const groupBlocks = Array.from({ length: Math.ceil(data.groups.length / 2) }, (_, i) => `gr-${i}`);
  const layout = { options: [groupBlocks.slice(0, 4), groupBlocks.slice(4)] };
  const { container } = render(<MeasurementSheet data={data} layout={layout} />);
  const pages = container.querySelectorAll<HTMLElement>('[data-sheet-page]');
  expect(pages).toHaveLength(4);
  for (const p of pages) {
    expect(p.style.height).toBe('1123px');
    expect(p.style.overflow).toBe('hidden');
    expect(p.style.minHeight).toBe('');
  }
  const [, , first, next] = [...pages];
  expect([...first.querySelectorAll('[data-block]')].map((b) => b.getAttribute('data-block'))).toEqual(groupBlocks.slice(0, 4));
  expect([...next.querySelectorAll('[data-block]')].map((b) => b.getAttribute('data-block'))).toEqual(groupBlocks.slice(4));
  const head = next.querySelector('[data-section-head]')!.textContent!;
  expect(head).toContain(`${ar.measurement_sheet.options}`);
  expect(head).toContain('(2 من 2)');
  expect(head).not.toContain('{{');
  expect(first.querySelector('[data-section-head]')!.textContent).not.toContain('2 من 2');
  expect(next.textContent).toContain('4 / 4');
});

it('an order with several pieces: the piece on every page\'s head', () => {
  const data = buildMeasurementSheet({
    kind: 'filled', set: 'womens', template: resolveMeasurementTemplate([], 'womens'), groups: resolveStyleOptions([]),
    values: { closureType: 'snaps' }, unit: 'cm', piece: { numbers: [1, 2], total: 3, name: 'فستان' },
    dicts: { ar, second: en }, secondLang: 'en', shopName: 'محل', logoUrl: null, customerName: 'سارة', orderNumber: 8, date: new Date('2026-11-30'),
  });
  const { container } = render(<MeasurementSheet data={data} />);
  const pages = container.querySelectorAll('[data-sheet-page]');
  expect(pages).toHaveLength(1);
  expect(pages[0].querySelector('[data-sheet-piece]')!.textContent).toContain('فستان');
});
