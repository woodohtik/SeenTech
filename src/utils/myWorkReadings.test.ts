import { describe, expect, it } from 'vitest';
import { byStage, cuttingList, donePieces, dueSoon, lateMine, type MyOrder } from './myWorkReadings';
import type { WorkflowStage } from '../types/expansion';

// seen-reports-by-role-study.md, sections 3.5 and 3.6 (phase 4): the tailor's «شغلي».
const now = new Date(2026, 11, 6, 10, 0); // Sun 6 Dec 2026, 10:00 local
const stages = [
  { stage_key: 'cutting', phase: 'in_progress', sort: 1 },
  { stage_key: 'sewing', phase: 'in_progress', sort: 2 },
  { stage_key: 'ready', phase: 'ready', sort: 3 },
  { stage_key: 'delivered', phase: 'delivered', sort: 4 },
] as unknown as WorkflowStage[];
const o = (id: string, status: string, delivery: string | null, pieces = 1, n = 0): MyOrder =>
  ({ id, status, deliveryDate: delivery, pieces, orderNumber: n, customerName: id });

describe('byStage', () => {
  it('my open orders\' pieces in each stage, in the stages\' order; delivered and cancelled left out', () => {
    expect(byStage([o('a', 'sewing', null, 3), o('b', 'cutting', null, 2), o('c', 'sewing', null, 1), o('d', 'delivered', null, 5), o('e', 'ready', null, 4)], stages))
      .toEqual([{ key: 'cutting', pieces: 2, orders: 1 }, { key: 'sewing', pieces: 4, orders: 2 }, { key: 'ready', pieces: 4, orders: 1 }]);
  });
});

describe('dueSoon', () => {
  it('not yet ready, due today or tomorrow, the soonest first', () => {
    const r = dueSoon([
      o('t2', 'sewing', '2026-12-07', 1, 2), o('t1', 'cutting', '2026-12-06', 1, 1), o('r', 'ready', '2026-12-06'),
      o('later', 'sewing', '2026-12-08'), o('past', 'sewing', '2026-12-05'),
    ], stages, now);
    expect(r.map((x) => x.id)).toEqual(['t1', 't2']);
  });
});

describe('lateMine', () => {
  it('past its date and not yet ready (ready and waiting for the customer is not the tailor\'s)', () => {
    expect(lateMine([o('a', 'sewing', '2026-12-05'), o('b', 'ready', '2026-12-01'), o('c', 'sewing', '2026-12-06')], stages, now).map((x) => x.id)).toEqual(['a']);
  });
});

describe('donePieces', () => {
  it('pieces that reached ready today, in the last 7 days, this month -- each order once, at its first ready', () => {
    const r = donePieces(
      [
        { order_id: 'a', at: '2026-12-06T08:00:00' }, { order_id: 'a', at: '2026-12-06T09:00:00' },
        { order_id: 'b', at: '2026-12-02T08:00:00' }, { order_id: 'c', at: '2026-11-30T08:00:00' },
        { order_id: 'd', at: '2026-12-01T08:00:00' },
      ],
      new Map([['a', 2], ['b', 3], ['c', 1], ['d', 4]]), now,
    );
    expect(r).toEqual({ today: 2, week: 10, month: 9 });
  });
});

describe('cuttingList', () => {
  it('the orders at cutting, the soonest first, each with its cloth and metres and whether it is short', () => {
    const r = cuttingList(
      [o('late', 'cutting', '2026-12-09', 1, 2), o('soon', 'cutting', '2026-12-07', 2, 1), o('sew', 'sewing', '2026-12-06')],
      [{ order_id: 'soon', fabric_id: 'f1', consumed_meters: 3.5 }, { order_id: 'soon', fabric_id: 'f1', consumed_meters: 1 }, { order_id: 'late', fabric_id: 'f2', consumed_meters: 2 }],
      new Map([['f1', 'قطن'], ['f2', 'صوف']]), new Set(['late']),
    );
    expect(r).toEqual([
      { order: expect.objectContaining({ id: 'soon' }), fabrics: [{ name: 'قطن', meters: 4.5 }], short: false },
      { order: expect.objectContaining({ id: 'late' }), fabrics: [{ name: 'صوف', meters: 2 }], short: true },
    ]);
  });
});
