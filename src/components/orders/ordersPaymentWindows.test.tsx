// @vitest-environment jsdom
import React, { useState } from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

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
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => chain(), rpc: async () => ({ data: null, error: null }) } }));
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
vi.mock('./InvoiceViewModal', () => ({ default: none }));
vi.mock('./OrderSummaryFallback', () => ({ default: none }));
vi.mock('../offers/OrderOffersRows', () => ({ default: none }));
vi.mock('../DateTimeDisplay', () => ({ default: none }));

import OrderPaymentModal from './OrderPaymentModal';
import OrderDetailsDrawer from './OrderDetailsDrawer';

afterEach(cleanup);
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
