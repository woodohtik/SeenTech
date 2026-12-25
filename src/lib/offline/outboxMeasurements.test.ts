import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-order-measure-inline-task.md, phase 2 (ه-4): with no connection «حفظ الطلب» leaves the customer's
// measurements in the queue and the order behind them; the order copies the customer's measurements on the
// server, so it is never sent before them.
const server = vi.hoisted(() => ({
  calls: [] as Array<[string, any]>,
  answers: {} as Record<string, any>,
}));
vi.mock('../supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    rpc: (fn: string, payload: any) => {
      server.calls.push([fn, payload]);
      const b: any = { setHeader: () => b, abortSignal: async () => server.answers[fn] ?? { data: {}, error: null, status: 200 } };
      return b;
    },
  },
}));
vi.mock('../../components/celebrate/celebrate', () => ({ celebrate: async () => null })); // its own test: outboxCelebrate
vi.mock('./connectivity', () => ({ checkConnectivityNow: async () => true, onConnectivityChange: () => () => {} }));
vi.mock('../logger', () => ({ logError: vi.fn() }));

import { offlineDb } from './db';
import { describeOutboxEntry, drainOutbox, enqueueCustomerMeasurements, enqueueTailoringOrder } from './outbox';

const order = (id: string, customer = 'c1') => enqueueTailoringOrder(id, { p_operation_id: id, p_order: { customer_id: customer }, p_items: [] });
const sent = () => server.calls.map(([fn, p]) => `${fn}:${p.p_operation_id ?? p.p_customer_id}`);

beforeEach(async () => {
  await offlineDb.outbox.clear();
  await offlineDb.cachedCustomers.clear();
  server.calls = [];
  server.answers = {};
});

describe("the customer's measurements saved with no connection", () => {
  it('are sent before the order saved after them, and both leave the queue', async () => {
    await enqueueCustomerMeasurements('c1', { length: 145 });
    await order('o1');
    expect(await drainOutbox()).toEqual({ synced: 2, failed: 0 });
    expect(sent()).toEqual(['save_customer_measurements:c1', 'create_tailoring_order:o1']);
    expect(server.calls[0][1]).toEqual({ p_customer_id: 'c1', p_measurements: { length: 145 } });
    expect(await offlineDb.outbox.count()).toBe(0);
  });

  it('not sent yet: their order waits for them, another customer\'s goes', async () => {
    await enqueueCustomerMeasurements('c1', { length: 145 });
    await order('o1');
    await order('o2', 'c2');
    server.answers.save_customer_measurements = { data: null, error: { message: 'bad gateway' }, status: 503 };
    expect(await drainOutbox()).toEqual({ synced: 1, failed: 1 });
    expect(sent()).toEqual(['save_customer_measurements:c1', 'create_tailoring_order:o2']);
    expect(await offlineDb.outbox.get('o1')).toMatchObject({ status: 'pending', retries: 0 });
  });

  it('refused for good: the order is not held for ever', async () => {
    await enqueueCustomerMeasurements('c1', { length: 145 });
    await order('o1');
    const m = (await offlineDb.outbox.toArray()).find((e) => e.type === 'customer_measurements')!;
    await offlineDb.outbox.update(m.id, { status: 'failed', retries: 5 });
    expect(await drainOutbox()).toEqual({ synced: 1, failed: 0 });
    expect(sent()).toEqual(['create_tailoring_order:o1']);
  });

  it('say whose they are in the «needs review» list', async () => {
    await offlineDb.cachedCustomers.put({ id: 'c1', tenantId: 't1', name: 'فيصل', cachedAt: 1 } as any);
    await enqueueCustomerMeasurements('c1', { length: 145 });
    const [entry] = await offlineDb.outbox.toArray();
    expect(await describeOutboxEntry(entry)).toMatchObject({ kind: 'customer_measurements', customerName: 'فيصل', paid: 0 });
  });
});
