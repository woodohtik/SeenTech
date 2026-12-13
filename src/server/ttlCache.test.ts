import { describe, it, expect, vi } from 'vitest';
import { createTtlCache } from './ttlCache';

function fakeClock(start = 0) {
  let now = start;
  return { clock: () => now, advance: (ms: number) => { now += ms; } };
}

describe('createTtlCache', () => {
  it('loads once within the time, again after it', async () => {
    const c = fakeClock();
    const cache = createTtlCache<number>(60_000, c.clock);
    const load = vi.fn(async () => 7);
    await cache.get('k', load);
    c.advance(59_999);
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(1);
    c.advance(2);
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shares one load between requests that arrive together', async () => {
    const cache = createTtlCache<number>(60_000);
    const load = vi.fn(async () => 7);
    await Promise.all([cache.get('k', load), cache.get('k', load)]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failure: the next request tries again', async () => {
    const cache = createTtlCache<number>(60_000);
    const load = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(7);
    await expect(cache.get('k', load)).rejects.toThrow('down');
    await expect(cache.get('k', load)).resolves.toBe(7);
  });

  it('clear() forgets everything at once', async () => {
    const cache = createTtlCache<number>(60_000);
    const load = vi.fn(async () => 7);
    await cache.get('k', load);
    cache.clear();
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keep() refuses a value: it is not kept', async () => {
    const cache = createTtlCache<{ ok: boolean }>(60_000);
    const load = vi.fn(async () => ({ ok: false }));
    await cache.get('k', load, (v) => v.ok);
    await new Promise((r) => setTimeout(r, 0));
    await cache.get('k', load, (v) => v.ok);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('never holds more than its limit', async () => {
    const c = fakeClock();
    const cache = createTtlCache<number>(60_000, c.clock, 3);
    for (const k of ['a', 'b', 'c', 'd', 'e']) await cache.get(k, async () => 1);
    expect(cache.size).toBeLessThanOrEqual(3);
  });
});
