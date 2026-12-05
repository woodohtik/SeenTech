import { describe, expect, it } from 'vitest';
import { collectOnDelivery, dueToday, readyDueToday, lateByTailor, readyNotCollected, workshopLoad, type HomeOrder } from './homeReadings';
import type { WorkflowStage } from '../types/expansion';

// seen-reports-by-role-study.md, phase 3 (ف10): the day's readings, one
// definition each (section 2), for every home page and the orders desk.

const now = new Date(2026, 11, 5, 10, 0); // 5 Dec 2026, 10:00 local
const stages = [
  { stage_key: 'cutting', phase: 'in_progress', sort: 1 },
  { stage_key: 'sewing', phase: 'in_progress', sort: 2 },
  { stage_key: 'ready', phase: 'ready', sort: 3 },
  { stage_key: 'delivered', phase: 'delivered', sort: 4 },
] as unknown as WorkflowStage[];

const o = (id: string, status: string, delivery: string | null, extra: Partial<HomeOrder> = {}): HomeOrder => ({
  id, status, deliveryDate: delivery, remainingAmount: 0, assignedTailorId: null, ...extra,
});

describe('dueToday', () => {
  it('counts what is due today and not delivered, and how many of them are ready', () => {
    const r = dueToday([
      o('a', 'sewing', '2026-12-05'), o('b', 'ready', '2026-12-05'), o('c', 'delivered', '2026-12-05'),
      o('d', 'sewing', '2026-12-06'), o('e', 'sewing', '2026-12-04'),
    ], stages, now);
    expect(r.orders.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.ready).toBe(1);
  });
});

describe('lateByTailor', () => {
  it('groups the late orders by their tailor, the most late first; no tailor is its own row', () => {
    const r = lateByTailor([
      o('a', 'sewing', '2026-12-01', { assignedTailorId: 't1' }), o('b', 'cutting', '2026-12-03', { assignedTailorId: 't2' }),
      o('c', 'sewing', '2026-12-02', { assignedTailorId: 't2' }), o('d', 'sewing', '2026-12-04'),
      o('e', 'ready', '2026-12-01', { assignedTailorId: 't1' }), o('f', 'delivered', '2026-12-01', { assignedTailorId: 't1' }),
      o('g', 'sewing', '2026-12-05', { assignedTailorId: 't1' }),
    ], stages, now);
    expect(r).toEqual([
      { tailorId: 't1', count: 2 }, { tailorId: 't2', count: 2 }, { tailorId: null, count: 1 },
    ]);
  });
});

describe('readyNotCollected', () => {
  it('lists what has been ready for 3 days or more, with what is still owed on it', () => {
    const since = new Map([['a', '2026-12-01T09:00:00Z'], ['b', '2026-12-04T09:00:00Z'], ['c', '2026-12-02T08:00:00Z']]);
    const r = readyNotCollected([
      o('a', 'ready', '2026-12-01', { remainingAmount: 50 }), o('b', 'ready', '2026-12-04'),
      o('c', 'ready', '2026-12-02', { remainingAmount: 30 }), o('d', 'ready', '2026-12-01'),
    ], stages, since, now);
    expect(r.orders.map((x) => x.id)).toEqual(['a', 'c']);
    expect(r.remaining).toBe(80);
  });
});

describe('collectOnDelivery', () => {
  it('the ready orders with something left to pay', () => {
    const r = collectOnDelivery([o('a', 'ready', null, { remainingAmount: 40 }), o('b', 'ready', null), o('c', 'sewing', null, { remainingAmount: 9 })], stages);
    expect(r.orders.map((x) => x.id)).toEqual(['a']);
    expect(r.remaining).toBe(40);
  });
});

describe('workshopLoad', () => {
  it('tailors by the work stages: how many orders each has at each', () => {
    const r = workshopLoad([
      o('a', 'cutting', null, { assignedTailorId: 't1' }), o('b', 'sewing', null, { assignedTailorId: 't1' }),
      o('c', 'sewing', null, { assignedTailorId: 't1' }), o('d', 'sewing', null),
      o('e', 'ready', null, { assignedTailorId: 't1' }), o('f', 'delivered', null, { assignedTailorId: 't2' }),
    ], stages);
    expect(r.stageKeys).toEqual(['cutting', 'sewing']);
    expect(r.rows).toEqual([
      { tailorId: 't1', counts: { cutting: 1, sewing: 2 }, total: 3 },
      { tailorId: null, counts: { sewing: 1 }, total: 1 },
    ]);
  });
});

describe('readyDueToday', () => {
  it("the orders desk's «جاهز للتسليم اليوم»: ready and due today, with what they still owe", () => {
    const r = readyDueToday([
      o('a', 'ready', '2026-12-05', { remainingAmount: 40 }), o('b', 'sewing', '2026-12-05'),
      o('c', 'ready', '2026-12-04', { remainingAmount: 10 }), o('d', 'delivered', '2026-12-05'),
    ], stages, now);
    expect(r.orders.map((x) => x.id)).toEqual(['a']);
    expect(r.remaining).toBe(40);
  });
});
