import { describe, it, expect } from 'vitest';
import { createTurnTimer } from './assistantTimings';

// seen-assistant-speed-task.md, phase 0: one timing per step of /api/chat,
// so the speed work starts from numbers, not guesses.

function fakeClock(start = 1000) {
  let now = start;
  return { clock: () => now, advance: (ms: number) => { now += ms; } };
}

describe('createTurnTimer', () => {
  it('records each phase as the time since the previous mark', () => {
    const c = fakeClock();
    const timer = createTurnTimer(c.clock);
    c.advance(12); timer.mark('auth');
    c.advance(30); timer.mark('settings');
    c.advance(8.04); timer.mark('usage');
    expect(timer.snapshot().phases).toEqual({ auth: 12, settings: 30, usage: 8 });
    expect(timer.snapshot().total).toBe(50);
  });

  it('starts from a given time, so the time before the route (sign-in) counts', () => {
    const c = fakeClock(1000);
    const timer = createTurnTimer(c.clock, 990);
    timer.mark('auth');
    expect(timer.snapshot().phases.auth).toBe(10);
  });

  it('adds up repeated parts and counts them (each tool call)', () => {
    const c = fakeClock();
    const timer = createTurnTimer(c.clock);
    timer.add('tool.getSalesSummary', 120.26);
    timer.add('tool.getSalesSummary', 80);
    timer.add('tool.permission', 3);
    const s = timer.snapshot();
    expect(s.phases['tool.getSalesSummary']).toBe(200.3);
    expect(s.counts['tool.getSalesSummary']).toBe(2);
    expect(s.counts['tool.permission']).toBe(1);
  });

  it('writes a Server-Timing header with safe names and one decimal', () => {
    const c = fakeClock();
    const timer = createTurnTimer(c.clock);
    c.advance(12.345); timer.mark('auth');
    timer.add('tool.get Sales', 5);
    expect(timer.serverTiming()).toBe('auth;dur=12.3, tool.get_Sales;dur=5.0');
  });

  it('keeps nothing but names and numbers (no question, no reply)', () => {
    const c = fakeClock();
    const timer = createTurnTimer(c.clock);
    c.advance(1); timer.mark('pre_model');
    const json = JSON.stringify(timer.snapshot());
    expect(Object.keys(timer.snapshot())).toEqual(['phases', 'counts', 'total']);
    expect(json).toMatch(/^[{}"\w.:,\d-]+$/);
  });
});
