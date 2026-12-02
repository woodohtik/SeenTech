import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { localDateISO } from './localDate';

// seen-live-audit-round3-2026-12-03-task.md M5: a voucher issued at 00:30
// in Riyadh took the previous day, because its default date came from
// toISOString() (UTC). The default is the shop's own calendar day.
describe('localDateISO', () => {
  it('is the Riyadh day at 00:30 Riyadh time, not the UTC day', () => {
    const halfPastMidnightRiyadh = new Date('2026-12-02T21:30:00Z'); // 3 Dec 00:30 in Riyadh
    expect(localDateISO(halfPastMidnightRiyadh, 'Asia/Riyadh')).toBe('2026-12-03');
  });

  it('is the same day late in the evening', () => {
    expect(localDateISO(new Date('2026-12-03T20:59:00Z'), 'Asia/Riyadh')).toBe('2026-12-03');
  });

  it('pads month and day', () => {
    expect(localDateISO(new Date('2026-01-05T09:00:00Z'), 'Asia/Riyadh')).toBe('2026-01-05');
  });
});

describe('screens that suggest a date use the shop day', () => {
  const files = [
    'src/components/PaymentVoucherModal.tsx',
    'src/components/Reports.tsx',
    'src/components/quotes/QuoteEditor.tsx',
    'src/components/quotes/QuotesPage.tsx',
    'src/components/printing/measurementSheetData.ts',
  ];
  for (const f of files) {
    it(`${f} does not cut a UTC timestamp into a date`, () => {
      const src = readFileSync(f, 'utf8');
      expect(src).not.toMatch(/toISOString\(\)\.(split\('T'\)\[0\]|slice\(0, 10\)|substring\(0, 10\))/);
    });
  }
});
