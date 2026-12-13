// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

let row: Record<string, unknown> = {};
const update = vi.fn();
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: row, error: null }) }) }),
      update: (r: unknown) => { update(r); return { eq: () => Promise.resolve({ error: null }) }; },
    }),
  },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import ShopNationalAddressCard from './ShopNationalAddressCard';

// seen-b2b-tax-invoice-official-task.md, phase 1 item 3: the shop's national address and bank.
afterEach(() => { cleanup(); update.mockClear(); });

const mount = async (data: Record<string, unknown>) => {
  row = data;
  await act(async () => { render(<ShopNationalAddressCard tenantId="t1" canEdit />); });
};

describe('the shop national address card', () => {
  it('a red warning for a saved VAT number of 14 digits; none for a valid one', async () => {
    await mount({ vat_number: '15484665644541' });
    expect(document.querySelector('[data-vat-invalid]')).not.toBeNull();
    cleanup();
    await mount({ vat_number: '300000000000003' });
    expect(document.querySelector('[data-vat-invalid]')).toBeNull();
  });

  it('the old address and city as a first draft', async () => {
    await mount({ address: 'طريق الإمام سعود', city: 'الرياض', postal_code: '13256' });
    expect((document.getElementById('shop-address-street') as HTMLInputElement).value).toBe('طريق الإمام سعود');
    expect((document.getElementById('shop-address-postal_code') as HTMLInputElement).value).toBe('13256');
  });

  it('a wrong IBAN is not saved; a right one is saved without its spaces', async () => {
    await mount({});
    fireEvent.change(document.getElementById('shop-iban')!, { target: { value: 'SA12' } });
    expect((document.querySelector('[data-save-shop-address]') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(document.getElementById('shop-iban')!, { target: { value: 'sa03 8000 0000 6080 1016 7519' } });
    fireEvent.change(document.getElementById('shop-bank-name')!, { target: { value: 'مصرف الراجحي' } });
    fireEvent.change(document.getElementById('shop-address-building_number')!, { target: { value: '24a68' } });
    await act(async () => { fireEvent.click(document.querySelector('[data-save-shop-address]')!); });
    expect(update).toHaveBeenCalledWith({
      iban: 'SA0380000000608010167519', bank_name: 'مصرف الراجحي',
      national_address: expect.objectContaining({ building_number: '2468', country: 'SA' }),
    });
    expect(screen.getByRole('status').textContent).toContain('settings_page.b2b.saved');
  });
});
