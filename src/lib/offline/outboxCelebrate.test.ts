import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-first-time-celebrations-task.md, phase 2: a sale or an order saved offline shows its «مبروك»
// when it reaches the server, not when it was kept on the device.
const server = vi.hoisted(() => ({ answer: { data: {} as any, error: null as any, status: 200 } }));
vi.mock('../supabase/client', () => {
  const call = () => {
    const b: any = { setHeader: () => b, abortSignal: () => Promise.resolve(server.answer) };
    return b;
  };
  return {
    supabase: {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
      rpc: () => call(),
      from: () => ({ insert: async () => server.answer }),
    },
  };
});
vi.mock('./connectivity', () => ({ checkConnectivityNow: async () => true, onConnectivityChange: () => () => {} }));
vi.mock('../logger', () => ({ logError: () => {} }));
const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../../components/celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));

import { offlineDb, type OutboxEntry } from './db';
import { drainOutbox } from './outbox';

const entry = (id: string, type: OutboxEntry['type']): OutboxEntry => ({
  id, type, payload: { p_operation_id: id, p_order: {}, p_items: [], p_invoice: {} },
  createdAt: Date.now(), status: 'pending', retries: 0, authUid: 'u1',
});

beforeEach(async () => {
  await offlineDb.outbox.clear();
  server.answer = { data: {}, error: null, status: 200 };
  celebrate.mockClear();
});

describe('«مبروك» from the offline queue', () => {
  it('an order reaches the server: the order\'s milestones, with the order to open', async () => {
    server.answer = { data: { order: { id: 'o-7' } }, error: null, status: 200 };
    await offlineDb.outbox.add(entry('op-1', 'tailoring_order'));
    await drainOutbox();
    expect(celebrate).toHaveBeenCalledWith(['first_order', 'orders_10', 'orders_100', 'first_payment'], { orderId: 'o-7' });
  });

  it('a sale reaches the server: the first sale and payment', async () => {
    await offlineDb.outbox.add(entry('op-2', 'pos_sale'));
    await drainOutbox();
    expect(celebrate).toHaveBeenCalledWith(['first_sale', 'first_payment']);
  });

  it('the server refuses it: nothing', async () => {
    server.answer = { data: null, error: { message: 'no', code: 'P0001' }, status: 400 };
    await offlineDb.outbox.add(entry('op-3', 'tailoring_order'));
    await drainOutbox();
    expect(celebrate).not.toHaveBeenCalled();
  });
});
