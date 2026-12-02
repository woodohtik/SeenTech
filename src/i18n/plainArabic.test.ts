import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round2-2026-12-02-task.md, T7: «Node، Serial، WinUSB، Zadig،
// WebUSB» in the printer settings, «Critical Zone» in data management, «ترحيل
// آلي» on a payment voucher, and labels that repeat themselves in English.
describe('the Arabic interface in plain words', () => {
  const ar = readFileSync('src/i18n/locales/ar.json', 'utf8');
  it('no developer terms', () => {
    for (const w of ['Zadig', 'WinUSB', 'WebUSB', 'Web Serial', 'Node.js', 'Critical Zone', 'ترحيل آلي', 'Audit', 'usbprint', 'bulk out', 'Iframe', 'Fast Thermal', 'Tax Control', 'Base Price', '(Preview)', '(Ledger)', '(Cash)', '(Gross)', '(Net)', '(WAC)', '(IFRS)', '(FIFO)']) {
      expect(ar, w).not.toContain(w);
    }
  });
  it('the data settings page has no English default left', () => {
    expect(readFileSync('src/components/settings/tabs/SettingsDataTab.tsx', 'utf8')).not.toMatch(/\((Critical Zone|Audit)\)/);
  });
});
