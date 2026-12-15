import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { formatPaymentMethodLabels } from './InvoiceReceipt';

// seen-split-payment-task.md (the founder, 15 December): «شبكة» prints «شبكة خارجية» on every invoice and
// receipt, alone too; the English stays Card. The screens keep «شبكة» -- the till's button (pos.card) too.
describe('«شبكة خارجية» on paper', () => {
  it('the receipt (asReceipt) and the till\'s invoice', () => {
    expect(formatPaymentMethodLabels('network').ar).toBe('شبكة خارجية');
    expect(formatPaymentMethodLabels('card').ar).toBe('شبكة خارجية');
    expect(formatPaymentMethodLabels('network').en).toMatch(/^Card/);
    expect(formatPaymentMethodLabels('cash')).toEqual({ ar: 'نقداً', en: 'Cash' });
  });

  // Phase 3: a till sale paid in parts prints both ways, names only, as the order's invoice does.
  it('a till sale paid cash + network', () => {
    expect(formatPaymentMethodLabels('split')).toEqual({ ar: 'نقدي + شبكة خارجية', en: 'Cash + Card' });
  });

  it('no printed document still says «شبكة / بطاقة»', () => {
    for (const f of ['src/components/printing/InvoiceReceipt.tsx', 'src/components/SalesRecord.tsx']) {
      expect(readFileSync(f, 'utf8')).not.toContain("'شبكة / بطاقة'");
    }
  });

  it('the printed key says it; the till\'s button keeps its name', () => {
    const ar = JSON.parse(readFileSync('src/i18n/locales/ar.json', 'utf8'));
    expect(ar.common.payment_methods.network_printed).toBe('شبكة خارجية');
    expect(ar.common.payment_methods.network).toBe('شبكة');
    expect(ar.pos.card).toBe('شبكة / مدى');
    const en = JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8'));
    expect(en.common.payment_methods.network_printed).toBe('Card');
  });
});
