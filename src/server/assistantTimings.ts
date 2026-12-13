// seen-assistant-speed-task.md, phase 0: where the time of one assistant turn
// goes. Names and milliseconds only -- never the question, the reply or a key.
//
//   mark(name)    a phase that ends now: the time since the previous mark.
//   add(name, ms) a part measured on its own (a tool call, a permission
//                 check); repeated parts add up and are counted.

export type Clock = () => number;

export interface TurnTimingsSnapshot {
  phases: Record<string, number>;
  counts: Record<string, number>;
  total: number;
}

export interface TurnTimer {
  mark(name: string): void;
  add(name: string, ms: number): void;
  /** Milliseconds since the turn started. */
  elapsed(): number;
  serverTiming(): string;
  snapshot(): TurnTimingsSnapshot;
}

const round1 = (ms: number) => Math.round(ms * 10) / 10;
const safeName = (name: string) => name.replace(/[^A-Za-z0-9_.-]/g, '_');

export function createTurnTimer(clock: Clock = () => performance.now(), start?: number): TurnTimer {
  const t0 = start ?? clock();
  let last = t0;
  const phases: Record<string, number> = {};
  const counts: Record<string, number> = {};

  return {
    mark(name) {
      const now = clock();
      phases[name] = (phases[name] ?? 0) + (now - last);
      last = now;
    },
    add(name, ms) {
      phases[name] = (phases[name] ?? 0) + ms;
      counts[name] = (counts[name] ?? 0) + 1;
    },
    elapsed() {
      return clock() - t0;
    },
    serverTiming() {
      return Object.entries(phases).map(([k, v]) => `${safeName(k)};dur=${v.toFixed(1)}`).join(', ');
    },
    snapshot() {
      const rounded: Record<string, number> = {};
      for (const [k, v] of Object.entries(phases)) rounded[safeName(k)] = round1(v);
      const countsOut: Record<string, number> = {};
      for (const [k, v] of Object.entries(counts)) countsOut[safeName(k)] = v;
      return { phases: rounded, counts: countsOut, total: round1(clock() - t0) };
    },
  };
}
