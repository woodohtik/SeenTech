import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { celebrate, celebrateStockItem, onCelebration, resetCelebrations } from './celebrate';

describe('celebrate (seen-first-time-celebrations-task.md, phase 2)', () => {
  beforeEach(() => { rpc.mockReset(); resetCelebrations(); });
  afterEach(() => resetCelebrations());

  it('claims the milestone and shows it when this is the shop\'s first time', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const shown = vi.fn();
    onCelebration(shown);
    await celebrate('first_customer');
    expect(rpc).toHaveBeenCalledWith('claim_milestone', { p_key: 'first_customer' });
    expect(shown).toHaveBeenCalledWith({ key: 'first_customer', ctx: {} });
  });

  it('claimed before (false): nothing shows', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const shown = vi.fn();
    onCelebration(shown);
    expect(await celebrate('first_customer')).toBeNull();
    expect(shown).not.toHaveBeenCalled();
  });

  it('the connection fails: nothing shows, and no retry', async () => {
    rpc.mockRejectedValueOnce(new Error('offline'));
    const shown = vi.fn();
    onCelebration(shown);
    expect(await celebrate('first_order')).toBeNull();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(shown).not.toHaveBeenCalled();
  });

  it('an error from the server: nothing shows', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    const shown = vi.fn();
    onCelebration(shown);
    expect(await celebrate('first_order')).toBeNull();
    expect(shown).not.toHaveBeenCalled();
  });

  it('several at once: all are claimed, the order shows (question 5)', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const shown = vi.fn();
    onCelebration(shown);
    await celebrate(['first_payment', 'first_order'], { orderId: 'o-1' });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(shown).toHaveBeenCalledTimes(1);
    expect(shown).toHaveBeenCalledWith({ key: 'first_order', ctx: { orderId: 'o-1' } });
  });

  it('a new stock item: the first fabric only for a fabric that is not a service', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await celebrateStockItem({ category: 'thread', is_service: false });
    await celebrateStockItem({ category: 'fabric', is_service: true });
    expect(rpc).not.toHaveBeenCalled();
    await celebrateStockItem({ category: 'fabric', is_service: false });
    expect(rpc).toHaveBeenCalledWith('claim_milestone', { p_key: 'first_fabric' });
  });

  it('a ready-made shop\'s new product: its first product, never for a service (seen-ready-made-vertical-task.md)', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await celebrateStockItem({ category: 'ready_made', is_service: true }, true);
    await celebrateStockItem({ category: 'ready_made', is_service: false });
    expect(rpc).not.toHaveBeenCalled();
    await celebrateStockItem({ category: 'ready_made', is_service: false }, true);
    expect(rpc).toHaveBeenCalledWith('claim_milestone', { p_key: 'first_product' });
  });

  it('nobody listening yet (the setup screen before the app): kept until the app shows', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await celebrate('setup_done');
    const shown = vi.fn();
    onCelebration(shown);
    expect(shown).toHaveBeenCalledWith({ key: 'setup_done', ctx: {} });
  });
});
