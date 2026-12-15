// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// seen-order-speed-number-fields-task.md, phase 2 item 4: in every payment window, typing an
// amount keeps the same field with the cursor in it (the new order's «المدفوع الآن» lost it
// after its first figure: OrderMoneyCard.test.tsx).

function chain(): any {
  const b: any = new Proxy({}, {
    get(_t, m: string) {
      if (m === 'then') return (ok: (v: unknown) => void) => ok({ data: [], error: null });
      if (m === 'maybeSingle' || m === 'single') return () => Promise.resolve({ data: null, error: null });
      return () => b;
    },
  });
  return b;
}
vi.mock('../lib/supabase/client', () => ({
  supabase: { from: () => chain(), rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {} },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 'S1', name: 'كاشير', role: 'cashier', branchId: 'B1' } }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), handleError: vi.fn() }) }));
vi.mock('../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn() }));
vi.mock('../hooks/useVerticalTerms', () => ({ useVerticalTerms: () => (k: string) => k }));
vi.mock('./shift/useShiftGate', () => ({ useShiftGate: () => ({ ready: true, shiftId: null, required: false }) }));
vi.mock('./PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));

import DebtSettleModal from './pos/DebtSettleModal';
import PosPaymentSheet from './pos/PosPaymentSheet';
import CustomerStatementModal from './customers/CustomerStatementModal';
import PaymentVoucherModal from './PaymentVoucherModal';
import CashOperationsModal from './CashOperationsModal';

afterEach(cleanup);
const t = ((k: string) => k) as any;

/** Focus the field, type a first figure, then the whole amount: the same element, still focused, holding it. */
function typesWhole(field: () => HTMLInputElement) {
  const before = field();
  before.focus();
  fireEvent.change(before, { target: { value: '1' } });
  const after = field();
  expect(after).toBe(before);
  expect(document.activeElement).toBe(before);
  fireEvent.change(after, { target: { value: '150' } });
  expect(field()).toBe(before);
  expect(document.activeElement).toBe(before);
  expect(before.value).toBe('150');
  // seen-order-speed-number-fields-task.md, phase 3 (batch 2): a NumberField -- text, and ٢٠٠ is 200.
  expect(before.type).toBe('text');
  fireEvent.change(before, { target: { value: '٢٠٠' } });
  expect(before.value).toBe('200');
}
const NUMBERS = 'input[inputmode="decimal"], input[inputmode="numeric"]';
const numberField = (i = 0) => () => document.querySelectorAll<HTMLInputElement>(NUMBERS)[i];

describe('the amount field of each payment window keeps the cursor', () => {
  it('«سداد المديونية» in the till', () => {
    const order = { id: 'O1', orderNumber: '12', orderDate: '2026-12-01', remainingAmount: 400 } as any;
    function Harness() {
      const [amounts, setAmounts] = useState<Record<string, number>>({});
      return <DebtSettleModal shouldReduceMotion isRtl t={t} selectedCustomer={{ id: 'C1', name: 'عميل' } as any} setIsDebtModalOpen={() => {}}
        debtOrdersLoading={false} debtOrders={[order]} customerUnpaidBalance={400} handleSettleAllDebt={async () => {}} isSettlingAllDebt={false}
        debtPayAmounts={amounts} setDebtPayAmounts={setAmounts} handleSettleDebtOrder={async () => {}} settlingOrderId={null} />;
    }
    render(<Harness />);
    typesWhole(numberField());
  });

  it('«المدفوع» in the till\'s payment sheet', () => {
    function Harness() {
      const [paid, setPaid] = useState(0);
      const [discount, setDiscount] = useState(0);
      const [method, setMethod] = useState<any>('cash');
      const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('fixed');
      return <PosPaymentSheet completedOrder={null} viewingInvoice={null} setViewingInvoice={() => {}} setIsPaymentModalOpen={() => {}} shouldReduceMotion isRtl t={t}
        invoiceData={null} toastError={() => {}} handleShareWhatsApp={() => {}} handleAttachInvoicePdf={async () => {}} setCompletedOrder={() => {}}
        selectedCustomer={null} customerUnpaidBalance={0} isB2B={false} setIsB2B={() => {}} setB2bData={() => {}} setIsB2bModalOpen={() => {}} b2bData={null as any}
        discountType={discountType} setDiscountType={setDiscountType} discountValue={discount} setDiscountValue={setDiscount} setPaymentMethod={setMethod}
        setPaidAmount={setPaid} totalAmount={575} paymentMethod={method} paidAmount={paid} calculatedDiscountAmount={0}
        isAutoPrintEnabled={false} setIsAutoPrintEnabled={() => {}} handleCheckout={async () => {}} loading={false} {...({} as any)} />;
    }
    render(<Harness />);
    const fields = document.querySelectorAll<HTMLInputElement>(NUMBERS);
    expect(fields.length).toBe(2); // the discount and the paid amount
    typesWhole(() => document.querySelectorAll<HTMLInputElement>(NUMBERS)[fields.length - 1]);
  });

  it('«سداد المتبقي» in the customer\'s statement', () => {
    const order = { id: 'O1', orderNumber: '12', status: 'ready', totalAmount: 500, paidAmount: 100, remainingAmount: 400, createdAt: '2026-12-01T10:00:00Z', items: [] } as any;
    render(<CustomerStatementModal customer={{ id: 'C1', name: 'عميل', phone: '0500000000' } as any} orders={[order]} onClose={() => {}} onRefresh={() => {}} tenantId="T1" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'saas.details' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'orders.pay_remaining' })[0]);
    typesWhole(() => document.getElementById('pay-amount-O1') as HTMLInputElement);
  });

  it('the supplier\'s payment voucher', () => {
    render(<PaymentVoucherModal supplier={{ id: 'P1', name: 'مورد', phone: '0500000000', balance: 900 }} tenantId="T1" tenantName="محل" onClose={() => {}} onSuccess={() => {}} />);
    typesWhole(numberField());
  });

  it('a cash deposit or withdrawal in the shift', () => {
    render(<CashOperationsModal shift={{ id: 'SH1', tenantId: 'T1', branchId: 'B1', staffId: 'S1', status: 'open', startTime: '2026-12-15T08:00:00Z', openingBalance: 0 } as any} tenantId="T1" onClose={() => {}} />);
    typesWhole(numberField());
  });
});
