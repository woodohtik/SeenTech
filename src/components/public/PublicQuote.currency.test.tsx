// @vitest-environment jsdom
/**
 * seen-live-audit-round4-2026-12-03-task.md, N5: the customer's quote link
 * read «400.00 ر.س» in Arabic and «400.00 ریال» in Urdu -- round 3 put the
 * riyal sign on every other money figure, the tracking link included.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.amount !== undefined ? `${k}:${o.amount}` : k), i18n: { language: 'ar' } }) }));
vi.mock('./PublicLanguageSwitch', () => ({ default: () => null }));
vi.mock('../CurrencySymbol', () => ({ CurrencySymbol: () => <svg data-riyal="1" /> }));

import PublicQuote from './PublicQuote';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const view = {
  shop: { name: 'محل', logo_url: null, phone: null },
  quote: { number: 1, status: 'sent', valid_until: '2026-12-10', deposit_percent: 30, customer_name: 'عميل', notes: null,
    chosen_option: null, responded_name: null, responded_at: null, tax_enabled: false, tax_type: 'exclusive' },
  lines: [{ option_key: null, kind: 'piece', name: 'ثوب شتوي', quantity: 1, price: 400, fabric: null }],
  options: [{ key: null, total: 400, tax: 0 }],
};

describe('the public quote', () => {
  it('shows the riyal sign, not a currency word', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => view })));
    const { container } = render(<PublicQuote token="tok" />);
    await screen.findByText('ثوب شتوي');
    expect(container.textContent).not.toContain('public_quote.currency');
    expect(container.querySelectorAll('[data-riyal]').length).toBeGreaterThanOrEqual(3);
  });
});
