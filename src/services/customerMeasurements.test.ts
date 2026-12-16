import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-order-measure-inline-task.md, phase 2 (ه-3 and ه-4): the one way an order saves its customer's measurements.
const rpc = vi.hoisted(() => vi.fn());
const enqueue = vi.hoisted(() => vi.fn());
const cached = vi.hoisted(() => vi.fn());
const net = vi.hoisted(() => ({ down: false }));
vi.mock('../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => ({ abortSignal: () => rpc(...a) }) } }));
vi.mock('../lib/offline/outbox', () => ({ isNetworkFailure: () => net.down, enqueueCustomerMeasurements: (...a: unknown[]) => enqueue(...a), SALE_TIMEOUT_MS: 15000 }));
vi.mock('../lib/offline/db', () => ({ offlineDb: { cachedCustomers: { update: (...a: unknown[]) => cached(...a) } } }));

import { saveCustomerMeasurements } from './customerMeasurements';

beforeEach(() => { vi.clearAllMocks(); net.down = false; rpc.mockResolvedValue({ error: null, status: 200 }); cached.mockResolvedValue(1); enqueue.mockResolvedValue(undefined); });

describe("an order saves its customer's measurements", () => {
  it('through save_customer_measurements', async () => {
    expect(await saveCustomerMeasurements('c1', { length: 145 } as any)).toBe('saved');
    expect(rpc).toHaveBeenCalledWith('save_customer_measurements', { p_customer_id: 'c1', p_measurements: { length: 145 } });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('with no connection: into the queue, and the device remembers them', async () => {
    net.down = true;
    rpc.mockResolvedValue({ error: { message: 'Failed to fetch' }, status: 0 });
    expect(await saveCustomerMeasurements('c1', { length: 145 } as any)).toBe('queued');
    expect(enqueue).toHaveBeenCalledWith('c1', { length: 145 });
    expect(cached).toHaveBeenCalledWith('c1', { measurements: { length: 145 } });
  });

  it('refused by the server: an error, nothing queued', async () => {
    rpc.mockResolvedValue({ error: { message: 'forbidden', code: '42501' }, status: 403 });
    await expect(saveCustomerMeasurements('c1', {} as any)).rejects.toMatchObject({ code: '42501' });
    expect(enqueue).not.toHaveBeenCalled();
  });
});
