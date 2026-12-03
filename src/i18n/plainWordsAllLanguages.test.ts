import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round3-2026-12-03-task.md N5/N6: round 2 (T7) cleared the
// developer terms from Arabic only; the Urdu and English shop screens still
// read «(Fast Thermal)», «(Critical Zone)», «(Audit)», and the payment voucher
// showed «PAYOUT AMOUNT». The platform's own screens (saas.*) are not the
// shop's and are left out.
const flat = (o: Record<string, unknown>, p = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flat(v as Record<string, unknown>, `${p}${k}.`) : [[`${p}${k}`, String(v)] as [string, string]]);

const BANNED = ['Fast Thermal', 'Critical Zone', 'Audit', 'Payout Amount', 'Payment Voucher formulation', 'Zadig', 'WinUSB', 'bulk out',
  '(Cash)', '(Bank)', '(Ledger)', '(WAC)', '(IFRS)', '(FIFO)', '(EOD)', '(Gross)', '(Net)', '(Admin)'];

describe('shop screens in plain words, in every language', () => {
  for (const lang of ['ar', 'en', 'ur']) {
    it(lang, () => {
      const entries = flat(JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')))
        .filter(([k]) => !k.startsWith('saas.'));
      const hits = entries.filter(([, v]) => BANNED.some((w) => v.includes(w))).map(([k, v]) => `${k} = ${v}`);
      expect(hits).toEqual([]);
    });
  }

  it('the payment voucher window has no English written into it', () => {
    const src = readFileSync('src/components/PaymentVoucherModal.tsx', 'utf8');
    expect(src).not.toContain('Payment Voucher formulation');
  });
});
