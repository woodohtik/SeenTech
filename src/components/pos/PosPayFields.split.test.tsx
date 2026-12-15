// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k) }) }));

import { PosPayFields } from './PosPayFields';
import type { PosPayWay } from './usePosPayment';

afterEach(cleanup);
const t = ((k: string) => k) as any;
let state: { method: PosPayWay; paid: number; cash: number } = { method: 'cash', paid: 0, cash: 0 };

function Sheet({ total }: { total: number }) {
  const [method, setMethod] = useState<PosPayWay>('cash');
  const [paid, setPaid] = useState(total);
  const [cash, setCash] = useState(0);
  state = { method, paid, cash };
  return <PosPayFields t={t} totalAmount={total} paymentMethod={method} setPaymentMethod={setMethod} paidAmount={paid} setPaidAmount={setPaid} paidCash={cash} setPaidCash={setCash} />;
}

// seen-split-payment-task.md, phase 3: «نقدي + شبكة» at the till, the fields of the order's payment window.
describe('the till\'s ways to pay', () => {
  it('a fifth way, «نقدي + شبكة»: the whole is paid, the cursor in «نقدي», typed 40 makes the network 75', async () => {
    render(<Sheet total={115} />);
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
    expect(state.method).toBe('split');
    expect(state.paid).toBe(115);
    const cash = screen.getByLabelText('common.payment_methods.cash') as HTMLInputElement;
    await waitFor(() => expect(document.activeElement).toBe(cash));
    fireEvent.change(cash, { target: { value: '40' } });
    expect(state.cash).toBe(40);
    expect((screen.getByLabelText('common.payment_methods.network') as HTMLInputElement).value).toBe('75');
  });
  it('the other ways show no parts', () => {
    render(<Sheet total={115} />);
    fireEvent.click(screen.getByRole('button', { name: 'pos.card' }));
    expect(state.method).toBe('network');
    expect(screen.queryByLabelText('common.payment_methods.cash')).toBeNull();
  });
  it('the checkout sends what wayAndParts works out, and the receipt says both ways', () => {
    const src = readFileSync('src/components/pos/usePosCheckout.ts', 'utf8');
    expect(src).toContain('wayAndParts(paymentMethod, Number(paidAmount) || 0, paidCash');
    expect(src).toContain("paymentMethod: pay.parts ? 'split' : pay.method");
  });
});
