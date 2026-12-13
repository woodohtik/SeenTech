// A small in-memory cache with a time limit, for values the server reads on
// every request (seen-assistant-speed-task.md, phase 2). Per running copy of
// the server; nothing is shared between copies.
//
// - Requests that arrive together share one load.
// - A load that fails, or whose value `keep` refuses, is not kept: the next
//   request reads again.
// - At most `maxEntries` values; past that, the expired go first, then all.

export interface TtlCache<V> {
  get(key: string, load: () => Promise<V>, keep?: (value: V) => boolean): Promise<V>;
  delete(key: string): void;
  clear(): void;
  readonly size: number;
}

export function createTtlCache<V>(ttlMs: number, clock: () => number = () => Date.now(), maxEntries = 5000): TtlCache<V> {
  const entries = new Map<string, { at: number; value: Promise<V> }>();
  const forget = (key: string, value: Promise<V>) => { if (entries.get(key)?.value === value) entries.delete(key); };
  const prune = () => {
    const now = clock();
    for (const [k, e] of entries) if (now - e.at >= ttlMs) entries.delete(k);
    if (entries.size >= maxEntries) entries.clear();
  };
  return {
    get(key, load, keep) {
      const hit = entries.get(key);
      if (hit && clock() - hit.at < ttlMs) return hit.value;
      if (entries.size >= maxEntries) prune();
      const value = load();
      entries.set(key, { at: clock(), value });
      value.then((v) => { if (keep && !keep(v)) forget(key, value); }, () => forget(key, value));
      return value;
    },
    delete(key) { entries.delete(key); },
    clear() { entries.clear(); },
    get size() { return entries.size; },
  };
}
