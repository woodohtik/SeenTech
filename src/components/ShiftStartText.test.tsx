// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
import { ShiftStartText } from './ShiftStartText';

afterEach(cleanup);

// seen-live-audit-round4-2026-12-03-task.md, M7: the bar read «البداية: 01:29 ص»
// for a shift opened 38 hours earlier, the day before.
describe('the shift start in the shift bar', () => {
  const now = new Date('2026-12-03T15:50:00');

  it('a shift from today shows its time only, with no warning', () => {
    const text = render(<ShiftStartText start="2026-12-03T09:00:00" now={now} />).container.textContent!;
    expect(text).not.toContain('2026');
    expect(text).not.toContain('sales.shift_open_since_earlier_day');
  });

  it('a shift from an earlier day shows its date and says it is still open from that day', () => {
    const text = render(<ShiftStartText start="2026-12-02T01:29:00" now={now} />).container.textContent!;
    expect(text).toContain('02/12/2026');
    expect(text).toContain('sales.shift_open_since_earlier_day');
  });
});
