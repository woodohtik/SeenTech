// @vitest-environment jsdom
import React, { useState } from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

// seen-order-speed-number-fields-task.md, phase 2 item 5: «تفاصيل الطلب» and «الدفع» were
// defined inside Orders(), so each render of the orders page (a new order arriving, a status
// changing) made them new components: React built them again, the payment form closed, and the
// amount typed and the cursor were gone. They live in their own files now.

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
const { rpc, readInvoice, said } = vi.hoisted(() => ({ rpc: vi.fn(), readInvoice: vi.fn(), said: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => chain(), rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../services/taxInvoiceService', () => ({ fetchTaxInvoiceForOrder: (...a: unknown[]) => readInvoice(...a), issueTaxInvoiceForOrder: vi.fn() }));
vi.mock('../../utils/shiftHelper', () => ({ getOpenShiftId: async () => 'S1' }));
vi.mock('../../utils/orderNotify', () => ({ notifyOrderStatusChange: vi.fn() }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn(async () => {}) }));
// The customer's statement's own.
vi.mock('../../hooks/useVerticalTerms', () => ({ useVerticalTerms: () => (k: string) => k }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 'ST1', name: 'كاشير' } }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => said }));
vi.mock('../shift/useShiftGate', () => ({ useShiftGate: () => ({ ensure: async () => 'open' }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
// The drawer's sections that read on their own: not what is tested here.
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
vi.mock('./InvoiceViewModal', () => ({ default: ({ view }: any) => <div data-testid="invoice">{`${view.invoice.orderId}${view.untaxed ? ` untaxed ${view.invoice.paidAmount}/${view.invoice.remainingAmount}` : ''}`}</div> }));
vi.mock('./OrderSummaryFallback', () => ({ default: ({ order }: any) => <div data-testid="receipt">{`${order.id} ${order.paidAmount}/${order.remainingAmount}`}</div> }));
vi.mock('../offers/OrderOffersRows', () => ({ default: none }));
vi.mock('../DateTimeDisplay', () => ({ default: none }));

import OrderPaymentModal from './OrderPaymentModal';
import OrderDetailsDrawer from './OrderDetailsDrawer';
import CustomerStatementModal from '../customers/CustomerStatementModal';
import { useOrderStatusUpdate } from './useOrderStatusUpdate';

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: null, error: null });
  readInvoice.mockImplementation(async (_shop: string, id: string) => ({ invoice: { id: 'INV', orderId: id }, tenant: {} }));
});
const t = ((k: string) => k) as any;
const ORDER = {
  id: 'O1', orderNumber: '1452', customerId: 'C1', customerName: 'عميل', status: 'ready', totalAmount: 500, paidAmount: 100,
  remainingAmount: 400, items: [], statusHistory: [], createdAt: '2026-12-15T08:00:00Z', orderDate: '2026-12-15T08:00:00Z',
} as any;
const setter = () => {};

it('the orders page defines no window inside itself: the two are imported', () => {
  const src = readFileSync('src/components/Orders.tsx', 'utf8');
  expect(src).not.toMatch(/const OrderDetailsDrawer = \(/);
  expect(src).not.toMatch(/const PaymentModal = \(/);
  expect(src).toMatch(/from '\.\/orders\/OrderDetailsDrawer'/);
  expect(src).toMatch(/from '\.\/orders\/OrderPaymentModal'/);
});

/** A page that renders the window, and a new order arriving that renders the page again. */
function OrdersPage({ children }: { children: (orders: number) => React.ReactNode }) {
  const [orders, setOrders] = useState(1);
  return <>{children(orders)}<button type="button" onClick={() => setOrders((n) => n + 1)}>new order</button></>;
}
const arrives = () => fireEvent.click(screen.getByRole('button', { name: 'new order' }));

describe('an amount being typed survives a new order arriving', () => {
  it('«الدفع»', () => {
    render(<OrdersPage>{() => (
      <OrderPaymentModal order={ORDER} tenantId="T1" toastError={setter} t={t} shiftGate={{} as any} currentStaff={null} pendingStatusUpdate={null} workflowStages={[]}
        setIsPaymentModalOpen={setter} setOrders={setter} setUnpaidOrders={setter} setSelectedOrder={setter} setPendingStatusUpdate={setter}
        i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} />
    )}</OrdersPage>);
    const field = () => document.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    const before = field();
    before.focus();
    fireEvent.change(before, { target: { value: '150' } });
    arrives();
    expect(field()).toBe(before);
    expect(before.value).toBe('150');
    expect(document.activeElement).toBe(before);
    // A NumberField (seen-order-speed-number-fields-task.md, phase 3, batch 2): text, and ٢٠٠ is 200.
    expect(before.type).toBe('text');
    fireEvent.change(before, { target: { value: '٢٠٠' } });
    expect(before.value).toBe('200');
  });

  it('«سداد المتبقي» in «تفاصيل الطلب»', () => {
    render(<OrdersPage>{() => (
      <OrderDetailsDrawer order={ORDER} tenantId="T1" tenant={null} currentStaff={null} toastError={setter} t={t} shiftGate={{} as any} setOrders={setter} setUnpaidOrders={setter}
        setSelectedOrder={setter} i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} setIsDetailsOpen={setter} orderPhone={() => ''}
        isLegacyVertical workflowStages={[]} canUpdateStatus={false} updateStatus={async () => {}} statusOptions={[]} vertical="tailoring" canEdit={false}
        canCreate={false} hasPermission={() => false} openNewOrder={setter} deliveryFor={null} setDeliveryFor={setter} canCollect staff={[]} tv={(k) => k}
        capabilities={{} as any} orderMeasurements={() => ({})} measurementUnit={'cm' as any} orderItemFields={[]} workCardMeasurements={() => []}
        setEditOrderId={setter} handlePrintOrder={async () => {}} sendToWhatsApp={setter} sendTrackingLink={setter} />
    )}</OrdersPage>);
    fireEvent.click(screen.getByRole('button', { name: 'orders.pay_remaining' }));
    const field = () => document.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    const before = field();
    before.focus();
    fireEvent.change(before, { target: { value: '150' } });
    arrives();
    expect(field()).toBe(before);
    expect(before.value).toBe('150');
    expect(document.activeElement).toBe(before);
    // A NumberField (seen-order-speed-number-fields-task.md, phase 3, batch 2): text, and ٢٠٠ is 200.
    expect(before.type).toBe('text');
    fireEvent.change(before, { target: { value: '٢٠٠' } });
    expect(before.value).toBe('200');
  });
});

// seen-invoice-after-delivery-payment-task.md: a payment or a delivery recorded opens that order's invoice by itself.
const gate = { ensure: async () => 'open' } as any;
const answer = (paid: number, remaining: number, completed = false) => rpc.mockResolvedValue({ data: { paid_amount: paid, remaining_amount: remaining, completed }, error: null });
const refuse = () => rpc.mockResolvedValue({ data: null, error: { message: 'رفض', code: 'P0001' } });
const settled = () => act(async () => { await new Promise((ok) => setTimeout(ok, 20)); });
const typeAmount = (value: string) => fireEvent.change(document.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!, { target: { value } });

describe('the invoice after «استكمال الدفع»', () => {
  const open = (onPaid: (o: any) => void, pending: { id: string; status: string } | null = null) => render(
    <OrderPaymentModal order={ORDER} tenantId="T1" toastError={setter} t={t} shiftGate={gate} currentStaff={null} pendingStatusUpdate={pending} workflowStages={[]}
      setIsPaymentModalOpen={setter} setOrders={setter} setUnpaidOrders={setter} setSelectedOrder={setter} setPendingStatusUpdate={setter}
      i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} onPaid={onPaid} />);

  it('handed over with the rest: once, with the order as it is now', async () => {
    const onPaid = vi.fn();
    answer(500, 0, true);
    open(onPaid, { id: 'O1', status: 'delivered' });
    fireEvent.click(screen.getByRole('button', { name: 'orders.confirm_payment_and_delivery' }));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(onPaid.mock.calls[0][0]).toMatchObject({ id: 'O1', paidAmount: 500, remainingAmount: 0, status: 'delivered' });
  });

  it('a part of it: the rest is still on the order', async () => {
    const onPaid = vi.fn();
    answer(250, 250);
    open(onPaid);
    typeAmount('150');
    fireEvent.click(screen.getByRole('button', { name: 'orders.confirm_payment_and_delivery' }));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(onPaid.mock.calls[0][0]).toMatchObject({ id: 'O1', paidAmount: 250, remainingAmount: 250, status: 'ready' });
  });

  it('refused: none', async () => {
    const onPaid = vi.fn();
    refuse();
    open(onPaid);
    fireEvent.click(screen.getByRole('button', { name: 'orders.confirm_payment_and_delivery' }));
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await settled();
    expect(onPaid).not.toHaveBeenCalled();
  });
});

describe('the invoice after «تأكيد التسليم» of an order paid in full', () => {
  const PAID = { ...ORDER, paidAmount: 500, remainingAmount: 0, history: [] };
  const deliver = async () => {
    const showInvoiceAfter = vi.fn();
    const setSelectedOrder = vi.fn();
    const fn = () => vi.fn();
    const { result } = renderHook(() => useOrderStatusUpdate({
      tenantId: 'T1', orders: [PAID, { ...PAID, id: 'O2' }], pendingStatusUpdate: { id: 'O1', status: 'delivered' }, canUpdateStatus: true, canCollect: true, workflowStages: [],
      isLegacyVertical: true, capabilities: {}, garmentComponents: { defaults: [], reload: fn() }, currentStaff: { id: 'ST1', name: 'كاشير' }, currentAuthUser: null, router: { refresh: fn() },
      t, toastError: said.error, toastSuccess: said.success, toastWarning: fn(), confirm: async () => true, hasPermission: () => true, startCancel: fn(), fetchOrders: fn(), orderMeasurements: () => ({}),
      orderPhone: () => '', setOpenStatusDropdownId: fn(), setSelectedOrder, setIsDetailsOpen: fn(), setDeliveryFor: fn(), setPendingStatusUpdate: fn(), setIsPaymentModalOpen: fn(),
      setIsConfirmDeliveryOpen: fn(), setCuttingPrompt: fn(), setOrders: fn(), setUnpaidOrders: fn(), setReadyPrompt: fn(), showInvoiceAfter,
    }));
    await act(() => result.current.confirmDelivery().catch(() => undefined)); // a refusal is reported by throwing
    return { showInvoiceAfter, setSelectedOrder };
  };

  it('once, with that order, delivered; the success message stays; the open details follow', async () => {
    const { showInvoiceAfter, setSelectedOrder } = await deliver();
    expect(showInvoiceAfter).toHaveBeenCalledTimes(1);
    expect(showInvoiceAfter.mock.calls[0][0]).toMatchObject({ id: 'O1', status: 'delivered', paidAmount: 500, remainingAmount: 0 });
    expect(said.success).toHaveBeenCalledWith('orders.order_delivered_success');
    const follow = setSelectedOrder.mock.calls[0][0];
    expect(follow(PAID)).toMatchObject({ id: 'O1', status: 'delivered' });
    expect(follow({ ...PAID, id: 'O9' })).toMatchObject({ id: 'O9', status: 'ready' });
    expect(follow(null)).toBeNull();
  });

  it('refused: none', async () => {
    refuse();
    const { showInvoiceAfter } = await deliver();
    expect(showInvoiceAfter).not.toHaveBeenCalled();
  });
});

describe('the invoice after «سداد المتبقي» in «تفاصيل الطلب»', () => {
  // The page: the open order takes the new numbers.
  function Details({ can, tenant = null }: { can: boolean; tenant?: any }) {
    const [order, setOrder] = useState<any>(ORDER);
    return (
      <OrderDetailsDrawer order={order} tenantId="T1" tenant={tenant} currentStaff={null} toastError={said.error} t={t} shiftGate={gate} setOrders={setter} setUnpaidOrders={setter}
        setSelectedOrder={setOrder} i18n={{ language: 'ar' } as any} money={(n) => <span>{n}</span>} setIsDetailsOpen={setter} orderPhone={() => ''}
        isLegacyVertical workflowStages={[]} canUpdateStatus={false} updateStatus={async () => {}} statusOptions={[]} vertical="tailoring" canEdit={false}
        canCreate={false} hasPermission={(p) => can && p === 'invoices.view'} openNewOrder={setter} deliveryFor={null} setDeliveryFor={setter} canCollect staff={[]} tv={(k) => k}
        capabilities={{} as any} orderMeasurements={() => ({})} measurementUnit={'cm' as any} orderItemFields={[]} workCardMeasurements={() => []}
        setEditOrderId={setter} handlePrintOrder={async () => {}} sendToWhatsApp={setter} sendTrackingLink={setter} />
    );
  }
  const pay = async (amount: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'orders.pay_remaining' }));
    typeAmount(amount);
    fireEvent.click(screen.getByRole('button', { name: 'orders.confirm_payment' }));
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await settled();
  };

  it('opens that order\'s invoice, read once', async () => {
    answer(500, 0);
    render(<Details can />);
    await pay('400');
    expect(screen.getByTestId('invoice').textContent).toBe('O1');
    expect(readInvoice).toHaveBeenCalledTimes(1);
  });

  it('no tax invoice: the receipt, with what is left now', async () => {
    answer(250, 250);
    readInvoice.mockResolvedValue(null);
    render(<Details can />);
    await pay('150');
    expect(screen.getByTestId('receipt').textContent).toBe('O1 250/250');
  });

  it('a shop with no tax: its own invoice, with the new numbers', async () => {
    answer(250, 250);
    render(<Details can tenant={{ id: 'T1', taxSettings: { enabled: false } }} />);
    await pay('150');
    expect(screen.getByTestId('invoice').textContent).toBe('O1 untaxed 250/250');
    expect(readInvoice).not.toHaveBeenCalled();
  });

  it('the invoice cannot be read: the payment stands, and no error is shown', async () => {
    answer(500, 0);
    readInvoice.mockRejectedValue(new Error('offline'));
    render(<Details can />);
    await pay('400');
    expect(screen.queryByTestId('invoice')).toBeNull();
    expect(screen.queryByTestId('receipt')).toBeNull();
    expect(said.error).not.toHaveBeenCalled();
  });

  it('without invoices.view: nothing opens and no error is shown', async () => {
    answer(500, 0);
    render(<Details can={false} />);
    await pay('400');
    expect(readInvoice).not.toHaveBeenCalled();
    expect(screen.queryByTestId('invoice')).toBeNull();
    expect(screen.queryByTestId('receipt')).toBeNull();
    expect(said.error).not.toHaveBeenCalled();
  });

  it('refused: none', async () => {
    refuse();
    render(<Details can />);
    await pay('400');
    expect(readInvoice).not.toHaveBeenCalled();
    expect(screen.queryByTestId('invoice')).toBeNull();
  });
});

describe('the invoice after a payment in the customer\'s statement', () => {
  const CUSTOMER = { id: 'C1', name: 'عميل', phone: '0500000000' } as any;
  const statement = (can: boolean) => render(<CustomerStatementModal customer={CUSTOMER} orders={[{ ...ORDER, id: 'O7', orderNumber: '77' }, ORDER]} onClose={setter} onRefresh={setter} tenantId="T1" canViewInvoice={can} />);
  // The second order of the two.
  const pay = async () => {
    const details = screen.getAllByRole('button', { name: 'saas.details' });
    fireEvent.click(details[details.length / 2]);
    fireEvent.click(screen.getAllByRole('button', { name: 'orders.pay_remaining' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'orders.confirm_payment' })[0]);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await settled();
  };

  it('opens the paid order\'s invoice', async () => {
    answer(500, 0);
    statement(true);
    await pay();
    const paid = (rpc.mock.calls[0][1] as any).p_order_id;
    expect(screen.getByTestId('invoice').textContent).toBe(paid);
    expect(readInvoice).toHaveBeenCalledTimes(1);
    expect(said.success).toHaveBeenCalledWith('orders.payment_success_toast');
  });

  it('no tax invoice: the receipt with the new numbers', async () => {
    answer(500, 0);
    readInvoice.mockResolvedValue(null);
    statement(true);
    await pay();
    expect(screen.getByTestId('receipt').textContent).toMatch(/ 500\/0$/);
  });

  it('without invoices.view: the success message only', async () => {
    answer(500, 0);
    statement(false);
    await pay();
    expect(readInvoice).not.toHaveBeenCalled();
    expect(screen.queryByTestId('invoice')).toBeNull();
    expect(said.success).toHaveBeenCalledWith('orders.payment_success_toast');
    expect(said.error).not.toHaveBeenCalled();
  });

  it('refused: none', async () => {
    refuse();
    statement(true);
    await pay();
    expect(readInvoice).not.toHaveBeenCalled();
  });
});
