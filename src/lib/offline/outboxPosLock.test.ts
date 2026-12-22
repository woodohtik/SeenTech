import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-remove-pos-mens-tailoring-task.md, phase 5 item 8: a device holds selling-screen sales
// saved with no network before the lock; after the lock they are sent as usual. The lock hides
// a screen, it does not stop the queue.
const server = vi.hoisted(() => ({ calls: [] as Array<{ fn: string; id: string }> }));
vi.mock('../supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    rpc: (fn: string, payload: { p_operation_id: string }) => {
      server.calls.push({ fn, id: payload.p_operation_id });
      const b: any = { setHeader: () => b, abortSignal: () => Promise.resolve({ data: {}, error: null, status: 200 }) };
      return b;
    },
    from: () => ({ insert: async () => ({ data: {}, error: null, status: 200 }) }),
  },
}));
vi.mock('../../components/celebrate/celebrate', () => ({ celebrate: async () => null })); // its own test: outboxCelebrate
vi.mock('./connectivity', () => ({ checkConnectivityNow: async () => true, onConnectivityChange: () => () => {} }));
vi.mock('../logger', () => ({ logError: () => {} }));

import { offlineDb, type OutboxEntry } from './db';
import { drainOutbox } from './outbox';

const sale = (id: string): OutboxEntry => ({
  id, type: 'pos_sale', payload: { p_operation_id: id, p_order: {}, p_items: [], p_invoice: {} },
  createdAt: Date.now() - 60_000, status: 'pending', retries: 0, authUid: 'u1',
});

beforeEach(async () => { await offlineDb.outbox.clear(); server.calls = []; });

describe('selling-screen sales saved before the lock', () => {
  it('are sent, each through the selling function, and leave the queue', async () => {
    await offlineDb.outbox.bulkPut([sale('before-lock-1'), sale('before-lock-2')]);
    expect(await drainOutbox()).toEqual({ synced: 2, failed: 0 });
    expect(server.calls.map((c) => c.id).sort()).toEqual(['before-lock-1', 'before-lock-2']);
    expect(new Set(server.calls.map((c) => c.fn))).toEqual(new Set(['create_pos_sale']));
    expect(await offlineDb.outbox.where('status').equals('pending').count()).toBe(0);
  });

  it('the queue never asks whether the shop has the selling screen', () => {
    const outbox = readFileSync('src/lib/offline/outbox.ts', 'utf8');
    expect(outbox).not.toMatch(/enabled_modules|isPosOn|useVerticalConfig|verticalService|salesSections/);
  });

  it('it is started by the app, not by the selling screen', () => {
    expect(readFileSync('src/App.tsx', 'utf8')).toContain('m.initOutboxSync()');
    for (const file of ['src/components/POS.tsx', 'src/components/pos/usePosCheckout.ts', 'src/components/Sales.tsx']) {
      expect(readFileSync(file, 'utf8'), file).not.toContain('initOutboxSync');
    }
  });
});
