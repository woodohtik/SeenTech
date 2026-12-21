// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-readiness-fixes-task.md P4 (UX-07): the picker speaks the interface's
// language -- Urdu included -- not a fixed Arabic/English pair.
const lang = vi.hoisted(() => ({ value: 'ur' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: lang.value } }) }));

import { DatePicker } from './DatePicker';

afterEach(cleanup);

test('the selected date is written in Urdu for an Urdu interface', () => {
  lang.value = 'ur';
  render(<DatePicker value="2026-11-22" onChange={() => {}} />);
  const urduNovember = new Intl.DateTimeFormat('ur-PK-u-ca-gregory-nu-latn', { month: 'long' }).format(new Date(2026, 10, 1));
  expect(screen.getByText(new RegExp(urduNovember))).toBeTruthy();
});

test('an empty picker shows its translated prompt', () => {
  lang.value = 'en';
  render(<DatePicker value="" onChange={() => {}} />);
  expect(screen.getByText('common.date_picker.select_date')).toBeTruthy();
});

// seen-merchant-trial-test-2026-11-26.md, phase 3 item 6.
import { fireEvent } from '@testing-library/react';

test('in Arabic the right arrow goes back a month and the left one forward', () => {
  lang.value = 'ar';
  render(<DatePicker value="2026-11-22" onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: /2026|22/ }));
  const prev = screen.getByRole('button', { name: 'common.date_picker.previous_month' });
  const next = screen.getByRole('button', { name: 'common.date_picker.next_month' });
  // In a right-to-left row the first button sits on the right.
  expect(prev.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('a delivery date cannot be in the past', () => {
  lang.value = 'en';
  const onChange = vi.fn();
  render(<DatePicker value="2026-11-22" onChange={onChange} minDate="2026-11-20" />);
  fireEvent.click(screen.getByRole('button', { name: /2026|22/ }));
  const past = screen.getAllByRole('button', { name: '19' })[0];
  expect((past as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(past);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole('button', { name: '21' })[0]);
  expect(onChange).toHaveBeenCalledWith('2026-11-21');
});

test('in Arabic the weekdays are one letter each, so they do not run together', () => {
  lang.value = 'ar';
  render(<DatePicker value="2026-11-22" onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: /2026|22/ }));
  expect(screen.getByText('خ')).toBeTruthy();
  expect(screen.queryByText('الخميس')).toBeNull();
});

// seen-full-live-audit-2026-12-02-task.md, T6: inside the new order (screen
// 720 high) the calendar's last row of days was under the form's button bar.
test('with no room under the field, the calendar opens above it', async () => {
  lang.value = 'en';
  Object.defineProperty(window, 'innerHeight', { value: 720, configurable: true });
  const rect = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 300, width: 300, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => rect(500, 548) as DOMRect);
  render(<DatePicker value="" onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: /common.date_picker.select_date/ }));
  expect((await screen.findByRole('dialog')).className).toContain('bottom-full');

  cleanup();
  spy.mockImplementation(() => rect(100, 148) as DOMRect);
  render(<DatePicker value="" onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: /common.date_picker.select_date/ }));
  const below = await screen.findByRole('dialog');
  expect(below.className).not.toContain('bottom-full');
  spy.mockRestore();
});

// seen-quick-start-and-no-scroll-order-task.md, phase 5: on a page that never scrolls (the new
// order) a calendar with no room under its field was cut by the bar at 390x750 and hidden behind
// the tabs at 360x640. Given `fit`, it opens as a window in the middle of the screen instead.
function fieldAt(bottom: number) {
  return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: bottom - 48, bottom, left: 0, right: 300, width: 300, height: 48, x: 0, y: bottom - 48, toJSON: () => ({}) } as DOMRect);
}

test('fit, with no room under the field: the calendar is a window on the page, and a day chosen in it closes it', () => {
  lang.value = 'ar';
  const onChange = vi.fn();
  const spy = fieldAt(window.innerHeight - 120);
  const { container } = render(<div id="root"><DatePicker fit value="" onChange={onChange} /></div>);
  fireEvent.click(screen.getByRole('button', { name: 'common.date_picker.select_date' }));
  const calendar = screen.getByRole('dialog');
  expect(calendar.getAttribute('aria-modal')).toBe('true');
  expect(container.contains(calendar), 'outside the field, where nothing cuts it').toBe(false);
  // A press inside the window is not "outside the field": it stays open.
  fireEvent.mouseDown(screen.getByRole('button', { name: 'common.date_picker.next_month' }));
  expect(screen.queryByRole('dialog')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'common.date_picker.today' }));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  spy.mockRestore();
});

test('fit, with room under the field: the calendar opens under it, as everywhere else', () => {
  lang.value = 'ar';
  const spy = fieldAt(100);
  const { container } = render(<DatePicker fit value="" onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'common.date_picker.select_date' }));
  const calendar = screen.getByRole('dialog');
  expect(calendar.getAttribute('aria-modal')).toBeNull();
  expect(container.contains(calendar)).toBe(true);
  spy.mockRestore();
});

// seen-order-measure-inline-task.md: at 390x750 the order's date had 436px between it and the bar, and the calendar is
// 479px with six weeks: it opened under the field with its last row and «اليوم» behind the bar.
test('fit, with less under the field than the calendar is tall: a window, not cut by the bar', () => {
  lang.value = 'ar';
  const spy = fieldAt(window.innerHeight - 88 - 436);
  render(<DatePicker fit value="" onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'common.date_picker.select_date' }));
  expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
  spy.mockRestore();
});

test('without fit the calendar stays by its field, room or not', () => {
  lang.value = 'ar';
  const spy = fieldAt(window.innerHeight - 120);
  const { container } = render(<DatePicker value="" onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'common.date_picker.select_date' }));
  expect(container.contains(screen.getByRole('dialog'))).toBe(true);
  spy.mockRestore();
});

// seen-readings-design-task.md, phase 4: the layout guard found «مسح التاريخ» 22x22 in «تقارير Z»
// (4px around a 14px icon); a target is 24px at least, on every screen with a DatePicker.
test('«مسح التاريخ» is a 24px target', () => {
  render(<DatePicker value="2026-12-01" onChange={() => {}} />);
  const clear = screen.getByLabelText('common.date_picker.clear');
  expect(clear.className).toMatch(/\bsize-6\b/);
  expect(clear.className).not.toMatch(/\bp-1\b/);
});
