// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const update = vi.fn();
const eqs: unknown[][] = [];
vi.mock('../../lib/supabase/client', () => ({
  supabase: { from: () => ({ update: (row: unknown) => { update(row); const q = { eq: (...a: unknown[]) => { eqs.push(a); return q; }, then: (r: (v: unknown) => void) => r({ error: null }) }; return q; } }) },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import B2BDataModal from './B2BDataModal';
import { EMPTY_B2B, type B2BData } from './b2bBuyer';

// seen-b2b-tax-invoice-official-task.md, Q2 and Q5: «أكمل بيانات المنشأة» at the till.
afterEach(() => { cleanup(); update.mockClear(); eqs.length = 0; });

const ADDRESS = { building_number: '3311', street: 'العليا', district: 'الورود', city: 'الرياض', postal_code: '12252', additional_number: '', country: 'SA' };
const t = ((k: string) => k) as any;

function Harness({ initial, sellerTrn, customerId = 'c1' }: { initial: B2BData; sellerTrn: string; customerId?: string | null }) {
  const [open, setOpen] = useState(true);
  const [data, setData] = useState<B2BData>(initial);
  const [isB2B, setIsB2B] = useState(true);
  return (
    <>
      <output data-testid="state">{JSON.stringify({ open, isB2B, data })}</output>
      <B2BDataModal isB2bModalOpen={open} setIsB2bModalOpen={setOpen} isRtl t={t} b2bData={data} setB2bData={setData} setIsB2B={setIsB2B}
        customerId={customerId} tenantId="t1" sellerTrn={sellerTrn} />
    </>
  );
}
const state = () => JSON.parse(screen.getByTestId('state').textContent!);

describe('«أكمل بيانات المنشأة»', () => {
  it('Q5: the shop without a valid VAT number is told so, and can only issue a simplified invoice', () => {
    render(<Harness initial={{ companyName: 'مؤسسة', trn: '302643542762553', address: ADDRESS }} sellerTrn="15484665644541" />);
    expect(screen.getByRole('alert').textContent).toBe('pos.b2b_seller_vat_required');
    expect(document.querySelector('[data-b2b-continue]')).toBeNull();
    fireEvent.click(document.querySelector('[data-b2b-simplified]')!);
    expect(state()).toMatchObject({ open: false, isB2B: false, data: { companyName: '', trn: '' } });
  });

  it('Q2: a missing address part is marked, and nothing is saved', async () => {
    render(<Harness initial={{ companyName: 'مؤسسة', trn: '302643542762553', address: { ...ADDRESS, district: '' } }} sellerTrn="300000000000003" />);
    await act(async () => { fireEvent.click(document.querySelector('[data-b2b-continue]')!); });
    expect(update).not.toHaveBeenCalled();
    expect(state().open).toBe(true);
    expect(document.getElementById('b2b-address-district')!.getAttribute('aria-invalid')).toBe('true');
  });

  it('completed: saved on the customer (its tenant), then back to the sale as a business invoice', async () => {
    render(<Harness initial={{ ...EMPTY_B2B, companyName: 'مؤسسة', trn: '302643542762553' }} sellerTrn="300000000000003" />);
    for (const [k, v] of Object.entries(ADDRESS)) {
      const el = document.getElementById(`b2b-address-${k}`) as HTMLInputElement | null;
      if (el && v) fireEvent.change(el, { target: { value: v } });
    }
    fireEvent.change(document.getElementById('b2b-cr')!, { target: { value: '10-1010-1010' } });
    await act(async () => { fireEvent.click(document.querySelector('[data-b2b-continue]')!); });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      company_name: 'مؤسسة', vat_number: '302643542762553', cr_number: '1010101010',
      national_address: expect.objectContaining({ street: 'العليا', district: 'الورود', postal_code: '12252', country: 'SA' }),
    }));
    expect(eqs).toEqual([['tenant_id', 't1'], ['id', 'c1']]);
    expect(state()).toMatchObject({ open: false, isB2B: true });
  });
});
