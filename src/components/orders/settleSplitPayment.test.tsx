// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-split-payment-task.md, phase 2 (d): «استكمال الدفع» -- the payment window and «سداد المتبقي» in
// «تفاصيل الطلب» -- take the rest part cash, part network, in one step (record_order_payment_split).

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
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => chain(), rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../utils/shiftHelper', () => ({ getOpenShiftId: async () => 'S1' }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn() }));
const t = ((k: string, o?: Record<string, unknown>) =>
  k === 'orders.split.confirm' ? `تأكيد: نقدي ${o?.cash} + شبكة ${o?.network}`
  : k === 'orders.split.part_note' ? `${o?.note} (${o?.method} ${o?.amount})` : k) as any;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t, i18n: { language: 'ar' } }) }));
const { none } = vi.hoisted(() => ({ none: () => null }));
vi.mock('./OrderImageGallery', () => ({ useOrderImageLinks: () => [], OrderImageGallery: none }));
vi.mock('./OrderImageBeforeAfter', () => ({ OrderImageBeforeAfter: none }));
vi.mock('./OrderAppointments', () => ({ OrderAppointments: none }));
vi.mock('./DesignApproval', () => ({ DesignApproval: none }));
vi.mock('./MaterialsNeed', () => ({ MaterialsNeed: none }));
vi.mock('./OrderPeople', () => ({ OrderPeople: none }));
vi.mock('./PartialDeliveries', () => ({ PartialDeliveries: none }));
vi.mock('./DeliveryReceipt', () => ({ DeliveryReceipt: none }));
vi.mock('./OrderAlterations', () => ({ OrderAlterations: none }));
vi.mock('./OrderMeasurementsSection', () => ({ default: none }));
vi.mock('./OrderLineTailoring', () => ({ default: none }));
vi.mock('./OrderItemAttributes', () => ({ default: none }));
vi.mock('./OrderWorkCard', () => ({ default: none }));
vi.mock('./OrderStepper', () => ({ default: none }));
vi.mock('./InvoiceViewModal', () => ({ default: none }));
vi.mock('./OrderSummaryFallback', () => ({ default: none }));
vi.mock('../offers/OrderOffersRows', () => ({ default: none }));
vi.mock('../DateTimeDisplay', () => ({ default: none }));

import OrderPaymentModal from './OrderPaymentModal';
import OrderDetailsDrawer from './OrderDetailsDrawer';

afterEach(cleanup);
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: { order_id: 'O1', paid_amount: 575, remaining_amount: 0, completed: false, parts: 2 }, error: null });
});
// 575, 200 paid in cash already: 375 left.
const ORDER = {
  id: 'O1', orderNumber: '1452', customerId: 'C1', customerName: 'عميل', status: 'ready', totalAmount: 575, paidAmount: 200,
  remainingAmount: 375, items: [], statusHistory: [], createdAt: '2026-12-15T08:00:00Z', orderDate: '2026-12-15T08:00:00Z',
  payments: [{ method: 'cash', amount: 200 }],
} as any;
const gate = { ensure: async () => 'open' } as any;
const noop = () => {};

const cash = () => screen.getByLabelText('common.payment_methods.cash') as HTMLInputElement;
const network = () => screen.getByLabelText('common.payment_methods.network') as HTMLInputElement;
const splitCall = () => rpc.mock.calls.find((c) => c[0] === 'record_order_payment_split');

describe('«الدفع»: 375 left, 75 cash and 300 network', () => {
  it('the parts are typed, the button says both, and one call takes both', async () => {
    const setOrders = vi.fn();
    render(<OrderPaymentModal order={ORDER} tenantId="T1" toastError={noop} t={t} shiftGate={gate} currentStaff={null} pendingStatusUpdate={null} workflowStages={[]}
      setIsPaymentModalOpen={noop} setOrders={setOrders} setUnpaidOrders={noop} setSelectedOrder={noop} setPendingStatusUpdate={noop}
      i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} />);
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
    expect(document.activeElement).toBe(cash());
    fireEvent.change(cash(), { target: { value: '75' } });
    expect(network().value).toBe('300');
    const confirm = screen.getByRole('button', { name: 'تأكيد: نقدي 75.00 + شبكة 300.00' });
    fireEvent.click(confirm);
    await waitFor(() => expect(splitCall()).toBeTruthy());
    expect(splitCall()![1]).toMatchObject({ p_order_id: 'O1', p_shift_id: 'S1', p_parts: [{ method: 'cash', amount: 75 }, { method: 'network', amount: 300 }] });
    expect(rpc.mock.calls.some((c) => c[0] === 'record_order_payment')).toBe(false);
    // The list's chip learns both ways at once.
    await waitFor(() => expect(setOrders).toHaveBeenCalled());
    const [patched] = setOrders.mock.calls[0][0]([ORDER]);
    expect(patched.remainingAmount).toBe(0);
    expect(patched.payments).toEqual([{ method: 'cash', amount: 200 }, { method: 'cash', amount: 75 }, { method: 'network', amount: 300 }]);
  });

  it('one way is as before: record_order_payment', async () => {
    render(<OrderPaymentModal order={ORDER} tenantId="T1" toastError={noop} t={t} shiftGate={gate} currentStaff={null} pendingStatusUpdate={null} workflowStages={[]}
      setIsPaymentModalOpen={noop} setOrders={noop} setUnpaidOrders={noop} setSelectedOrder={noop} setPendingStatusUpdate={noop}
      i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} />);
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.network' }));
    fireEvent.click(screen.getByRole('button', { name: 'orders.confirm_payment_and_delivery' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('record_order_payment', expect.objectContaining({ p_amount: 375, p_method: 'network' })));
    expect(splitCall()).toBeUndefined();
  });

  // The golden paths went red on seen-order-speed-number-fields phase 3: they found the amount as the window's one
  // «spinbutton», and a NumberField is a text box. The amount is found by its name now, as a person hears it.
  it('the amount is named by its label', () => {
    render(<OrderPaymentModal order={ORDER} tenantId="T1" toastError={noop} t={t} shiftGate={gate} currentStaff={null} pendingStatusUpdate={null} workflowStages={[]}
      setIsPaymentModalOpen={noop} setOrders={noop} setUnpaidOrders={noop} setSelectedOrder={noop} setPendingStatusUpdate={noop}
      i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} />);
    expect((screen.getByRole('textbox', { name: 'orders.pay_amount_now' }) as HTMLInputElement).value).toBe('375');
  });
});

describe('«سداد المتبقي» in «تفاصيل الطلب»', () => {
  it('cash + network takes both parts in one call', async () => {
    render(<OrderDetailsDrawer order={ORDER} tenantId="T1" tenant={null} currentStaff={null} toastError={noop} t={t} shiftGate={gate} setOrders={noop} setUnpaidOrders={noop}
      setSelectedOrder={noop} i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} setIsDetailsOpen={noop} orderPhone={() => ''}
      isLegacyVertical workflowStages={[]} canUpdateStatus={false} updateStatus={async () => {}} statusOptions={[]} vertical="tailoring" canEdit={false}
      canCreate={false} hasPermission={() => false} openNewOrder={noop} deliveryFor={null} setDeliveryFor={noop} canCollect staff={[]} tv={(k) => k}
      capabilities={{} as any} orderMeasurements={() => ({})} measurementUnit={'cm' as any} orderItemFields={[]} workCardMeasurements={() => []}
      setEditOrderId={noop} handlePrintOrder={async () => {}} sendToWhatsApp={noop} sendTrackingLink={noop} />);
    fireEvent.click(screen.getByRole('button', { name: 'orders.pay_remaining' }));
    const amount = document.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    fireEvent.change(amount, { target: { value: '375' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
    fireEvent.change(cash(), { target: { value: '75' } });
    expect(network().value).toBe('300');
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد: نقدي 75.00 + شبكة 300.00' }));
    await waitFor(() => expect(splitCall()).toBeTruthy());
    expect(splitCall()![1].p_parts).toMatchObject([{ method: 'cash', amount: 75 }, { method: 'network', amount: 300 }]);
  });
});
