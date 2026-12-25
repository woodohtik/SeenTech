// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../../types';

// seen-split-large-files-task.md, wave D: Orders.tsx's stage moves --
// updateStatus, performStatusUpdate, continueWithShortage, confirmDelivery --
// pinned as they behave, for the move to orders/useOrderStatusUpdate.ts.
// These tests stay as they are after the move.

const rpc = vi.hoisted(() => vi.fn());
const notify = vi.hoisted(() => vi.fn());
const track = vi.hoisted(() => vi.fn());
const firestoreError = vi.hoisted(() => vi.fn());
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc } }));
vi.mock('../../utils/orderNotify', () => ({ notifyOrderStatusChange: notify }));
vi.mock('../../services/analyticsService', () => ({ analytics: { track }, AnalyticsEvent: { ORDER_DELIVERED: 'order_delivered' } }));
vi.mock('../../services/garmentComponentsService', () => ({ saveGarmentComponentDefaults: vi.fn(() => Promise.resolve()) }));
const celebrate = vi.hoisted(() => vi.fn(async () => null));
vi.mock('../celebrate/celebrate', () => ({ celebrate }));
vi.mock('../../lib/appErrors', async (orig) => ({ ...(await orig<typeof import('../../lib/appErrors')>()), handleFirestoreError: firestoreError }));

import { useOrderStatusUpdate, type OrderStatusUpdateDeps } from './useOrderStatusUpdate';

const order = (over: Partial<Order> & Record<string, unknown> = {}): Order => ({
  id: 'o1', customerId: 'c1', customerName: 'خالد', customerPhone: '0500000000', status: 'measurements_taken',
  totalAmount: 200, remainingAmount: 0, items: [], history: [], notes: '', ...over,
} as unknown as Order);
const clothLine = { id: 'i1', fabricId: 'f1', fabric: 'قطن', garmentType: 'ثوب', quantity: 1, consumedMeters: 3 };

function deps(over: Partial<OrderStatusUpdateDeps> = {}): OrderStatusUpdateDeps {
  return {
    tenantId: 't1',
    orders: [order()],
    pendingStatusUpdate: null,
    canUpdateStatus: true,
    canCollect: true,
    workflowStages: [],
    isLegacyVertical: true,
    capabilities: { body_measurements: 'thobe' } as any,
    garmentComponents: { defaults: [], reload: vi.fn() } as any,
    currentStaff: { id: 's1', name: 'سالم' } as any,
    currentAuthUser: { id: 'u1' } as any,
    router: { refresh: vi.fn() } as any,
    t: ((k: string) => k) as any,
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
    toastWarning: vi.fn(),
    confirm: vi.fn(async () => true) as any,
    hasPermission: vi.fn(() => true),
    startCancel: vi.fn(),
    showInvoiceAfter: vi.fn(),
    fetchOrders: vi.fn(async () => undefined),
    orderMeasurements: () => ({}),
    orderPhone: (o: Order) => o.customerPhone || '',
    setOpenStatusDropdownId: vi.fn(),
    setSelectedOrder: vi.fn(),
    setIsDetailsOpen: vi.fn(),
    setDeliveryFor: vi.fn(),
    setPendingStatusUpdate: vi.fn(),
    setIsPaymentModalOpen: vi.fn(),
    setIsConfirmDeliveryOpen: vi.fn(),
    setCuttingPrompt: vi.fn(),
    setOrders: vi.fn(),
    setUnpaidOrders: vi.fn(),
    setReadyPrompt: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ error: null });
});

describe('useOrderStatusUpdate: a plain move', () => {
  it('to «جاهز»: update_order_status with the stage and its history note, the lists patched, the ready prompt', async () => {
    const d = deps();
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'ready'));
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe('update_order_status');
    expect(args).toMatchObject({ p_order_id: 'o1', p_status: 'ready', p_status_key: 'ready', p_history_note: 'orders.status_change_note' });
    expect(String(args.p_notes)).toContain('ready');
    expect(d.setOpenStatusDropdownId).toHaveBeenCalledWith(null);
    expect(d.setOrders).toHaveBeenCalledTimes(1);
    expect(d.setUnpaidOrders).toHaveBeenCalledTimes(1);
    expect(d.setCuttingPrompt).toHaveBeenCalledWith(null);
    expect(notify).toHaveBeenCalledWith('o1');
    expect(d.router.refresh).toHaveBeenCalled();
    expect(d.toastSuccess).toHaveBeenCalledWith('orders.status_updated_success');
    expect(d.setReadyPrompt).toHaveBeenCalledWith({ customerName: 'خالد', orderNumber: undefined, totalAmount: 200, trackingToken: undefined, phone: '0500000000' });
    // the patch the lists get
    const patch = (d.setOrders as any).mock.calls[0][0];
    const [moved, other] = patch([order(), order({ id: 'o2' })]);
    expect(moved.status).toBe('ready');
    expect(moved.history).toHaveLength(1);
    expect(other.status).toBe('measurements_taken');
  });

  it('a refusal from the server goes to handleFirestoreError, nothing patched', async () => {
    rpc.mockResolvedValue({ error: { message: 'no' } });
    const d = deps();
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'sewing'));
    expect(firestoreError).toHaveBeenCalledTimes(1);
    expect(d.setOrders).not.toHaveBeenCalled();
    expect(d.toastSuccess).not.toHaveBeenCalled();
  });
});

describe('useOrderStatusUpdate: cutting with short cloth', () => {
  it('the cloth window first; short stock keeps the move and asks for a reason; the reason sends it on', async () => {
    const o = order({ items: [clothLine] as any });
    const d = deps({ orders: [o] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));

    await act(() => result.current.updateStatus('o1', 'cutting'));
    expect(rpc).not.toHaveBeenCalled();
    expect(d.setCuttingPrompt).toHaveBeenCalledWith(expect.objectContaining({
      id: 'o1', status: 'cutting', lines: [expect.objectContaining({ lineKey: 'i1', fabricId: 'f1', meters: 3 })],
    }));

    rpc.mockResolvedValueOnce({ error: { hint: 'fabric_shortage', message: 'القماش ناقص 1 م' } });
    const lines = (d.setCuttingPrompt as any).mock.calls[0][0].lines;
    await act(() => result.current.performStatusUpdate(o, 'cutting', undefined, lines));
    expect(rpc.mock.calls[0][0]).toBe('update_order_status_with_fabric');
    expect(rpc.mock.calls[0][1].p_fabric_lines).toEqual([{ line_key: 'i1', fabric_id: 'f1', meters: 3 }]);
    expect(result.current.fabricShortage).toEqual({
      args: expect.objectContaining({ p_order_id: 'o1', p_status: 'cutting', p_fabric_lines: [{ line_key: 'i1', fabric_id: 'f1', meters: 3 }] }),
      message: 'القماش ناقص 1 م',
    });
    expect(d.setOrders).not.toHaveBeenCalled();
    expect(firestoreError).not.toHaveBeenCalled();

    // a reason under three letters sends nothing
    act(() => result.current.setShortageReason('ab'));
    await act(() => result.current.continueWithShortage());
    expect(rpc).toHaveBeenCalledTimes(1);

    act(() => result.current.setShortageReason('  من بقايا التوب  '));
    await act(() => result.current.continueWithShortage());
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[1][0]).toBe('continue_with_fabric_shortage');
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_order_id: 'o1', p_reason: 'من بقايا التوب' });
    expect(result.current.fabricShortage).toBeNull();
    expect(result.current.shortageBusy).toBe(false);
    expect(d.toastSuccess).toHaveBeenCalledWith('orders.fabric_shortage_continued');
    expect(d.fetchOrders).toHaveBeenCalled();
  });

  it('measurements missing at cutting: asked first, and «لا» stops the move', async () => {
    const d = deps({ confirm: vi.fn(async () => false) as any });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'cutting'));
    expect(d.confirm).toHaveBeenCalledTimes(1);
    expect(rpc).not.toHaveBeenCalled();
    expect(d.setCuttingPrompt).not.toHaveBeenCalled();
  });

  it('canReconcileStock is the inventory.reconcile permission', () => {
    const d = deps({ hasPermission: vi.fn((p: string) => p === 'inventory.reconcile') as any });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    expect(result.current.canReconcileStock).toBe(true);
  });
});

describe('useOrderStatusUpdate: delivery', () => {
  it('with money left: the payment window, nothing sent', async () => {
    const o = order({ status: 'ready', remainingAmount: 50 });
    const d = deps({ orders: [o] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'delivered'));
    expect(d.setPendingStatusUpdate).toHaveBeenCalledWith({ id: 'o1', status: 'delivered' });
    expect(d.setSelectedOrder).toHaveBeenCalledWith(o);
    expect(d.setIsPaymentModalOpen).toHaveBeenCalledWith(true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('with money left and no payments.collect: refused', async () => {
    const d = deps({ orders: [order({ status: 'ready', remainingAmount: 50 })], canCollect: false });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'delivered'));
    expect(d.toastError).toHaveBeenCalledWith('orders.cannot_deliver_unpaid');
    expect(d.setIsPaymentModalOpen).not.toHaveBeenCalled();
  });

  it('paid in full: the confirm window; confirming sends delivered and takes it off the unpaid list', async () => {
    const o = order({ status: 'ready' });
    const d = deps({ orders: [o] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'delivered'));
    expect(d.setIsConfirmDeliveryOpen).toHaveBeenCalledWith(true);
    expect(rpc).not.toHaveBeenCalled();

    const d2 = deps({ orders: [o], pendingStatusUpdate: { id: 'o1', status: 'delivered' } });
    const { result: r2 } = renderHook(() => useOrderStatusUpdate(d2));
    await act(() => r2.current.confirmDelivery());
    expect(rpc).toHaveBeenCalledWith('update_order_status', expect.objectContaining({
      p_order_id: 'o1', p_status: 'delivered', p_status_key: 'delivered', p_history_note: 'orders.order_delivered_closed_note',
    }));
    expect(track).toHaveBeenCalledWith('order_delivered', { order_id: 'o1', customer_id: 'c1', total_amount: 200 });
    const unpaid = (d2.setUnpaidOrders as any).mock.calls[0][0];
    expect(unpaid([o, order({ id: 'o2' })]).map((x: Order) => x.id)).toEqual(['o2']);
    expect(d2.setIsConfirmDeliveryOpen).toHaveBeenCalledWith(false);
    expect(d2.setPendingStatusUpdate).toHaveBeenCalledWith(null);
    expect(d2.toastSuccess).toHaveBeenCalledWith('orders.order_delivered_success');
  });

  it('delivered: «مبروك» asked for the first delivery; refused: not (seen-first-time-celebrations-task.md)', async () => {
    const o = order({ status: 'ready' });
    const d = deps({ orders: [o], pendingStatusUpdate: { id: 'o1', status: 'delivered' } });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.confirmDelivery());
    expect(celebrate).toHaveBeenCalledWith('first_delivery');
    celebrate.mockClear();
    rpc.mockResolvedValue({ error: { message: 'no' } });
    await act(() => result.current.confirmDelivery());
    expect(celebrate).not.toHaveBeenCalled();
  });

  it('a move to another stage: no «مبروك»', async () => {
    const d = deps();
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'ready'));
    expect(celebrate).not.toHaveBeenCalled();
  });

  it('confirmDelivery with nothing pending does nothing', async () => {
    const d = deps();
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.confirmDelivery());
    expect(rpc).not.toHaveBeenCalled();
  });

  it('«تسليم جزئي» opens the pieces window first; once recorded, the move is sent', async () => {
    const o = order({ status: 'ready' });
    const d = deps({ orders: [o] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'partial_delivered'));
    expect(d.setDeliveryFor).toHaveBeenCalledWith('o1');
    expect(d.setIsDetailsOpen).toHaveBeenCalledWith(true);
    expect(rpc).not.toHaveBeenCalled();
    await act(() => result.current.updateStatus('o1', 'partial_delivered', undefined, true));
    expect(rpc).toHaveBeenCalledWith('update_order_status', expect.objectContaining({ p_status: 'partial_delivered' }));
  });
});

describe('useOrderStatusUpdate: moves that are not allowed', () => {
  it('without orders.update_status: refused', async () => {
    const d = deps({ canUpdateStatus: false });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'sewing'));
    expect(d.toastError).toHaveBeenCalledWith('orders.no_status_permission');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a delivered order is locked', async () => {
    const d = deps({ orders: [order({ status: 'delivered' })] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'ready'));
    expect(d.toastError).toHaveBeenCalledWith('orders.cannot_edit_delivered');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('an order that is not in the list: nothing', async () => {
    const d = deps();
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('nope', 'ready'));
    expect(rpc).not.toHaveBeenCalled();
    expect(d.toastError).not.toHaveBeenCalled();
  });

  it('back to an earlier stage: asked, and «لا» stops it', async () => {
    const d = deps({ orders: [order({ status: 'ready' })], confirm: vi.fn(async () => false) as any });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'sewing'));
    expect(d.confirm).toHaveBeenCalledWith('orders.move_back_confirm');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('cancelling goes to the cancel window, never straight to the server', async () => {
    const o = order();
    const d = deps({ orders: [o] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'cancelled'));
    expect(d.startCancel).toHaveBeenCalledWith(o);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('useOrderStatusUpdate: a POS sale', () => {
  it('its cloth taken at the sale: the window is offered (optional), no measurements question', async () => {
    const o = order({ kind: 'pos_sale', fabricDeductedAt: '2026-12-01T10:00:00Z', items: [{ ...clothLine, fabricTakenMeters: 3 }] as any });
    const d = deps({ orders: [o] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'cutting'));
    expect(d.confirm).not.toHaveBeenCalled();
    expect(d.setCuttingPrompt).toHaveBeenCalledWith({
      id: 'o1', status: 'cutting', notes: undefined, optional: true,
      lines: [expect.objectContaining({ lineKey: 'i1', meters: 3, takenMeters: 3 })],
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('with no cloth line: straight to the server', async () => {
    const d = deps({ orders: [order({ kind: 'pos_sale' })] });
    const { result } = renderHook(() => useOrderStatusUpdate(d));
    await act(() => result.current.updateStatus('o1', 'cutting'));
    expect(d.confirm).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith('update_order_status', expect.objectContaining({ p_status: 'cutting' }));
  });
});
