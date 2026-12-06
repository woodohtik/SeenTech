import { describe, expect, it } from 'vitest';
import { fromReadings, readingIds, type RawOpenReadings } from './openOrderReadings';
import type { HomeOrder } from '../../utils/homeReadings';

// seen-reports-by-role-study.md, phase 5a: the database counts (report_open_order_readings,
// its cases in src/shared/readingsCases.json); the page only puts its orders on the cards.
const raw: RawOpenReadings = {
  today: '2026-12-06',
  due_today: { ids: ['a', 'b'], ready: 1 },
  ready_due_today: { ids: ['b'], remaining: 30 },
  late: { ids: ['c', 'd'], by_tailor: [{ tailor_id: 'T2', count: 1 }, { tailor_id: null, count: 1 }] },
  ready_not_collected: { ids: ['e'], remaining: 120, days: 3 },
  collect_on_delivery: { ids: ['b', 'e'], remaining: 150 },
  workshop_load: [
    { tailor_id: 'T1', stage_key: 'measurements_taken', count: 1 },
    { tailor_id: 'T1', stage_key: 'sewing', count: 2 },
    { tailor_id: null, stage_key: 'cutting', count: 1 },
  ],
};
const order = (id: string): HomeOrder => ({ id, status: 'ready', orderNumber: id, customerName: `عميل ${id}` });
const byId = new Map(['a', 'b', 'c', 'd', 'e'].map((id) => [id, order(id)]));
const stages = [
  { stage_key: 'measurements_taken', phase: 'received', sort: 1 },
  { stage_key: 'cutting', phase: 'in_progress', sort: 2 },
  { stage_key: 'sewing', phase: 'in_progress', sort: 3 },
  { stage_key: 'ready', phase: 'ready', sort: 6 },
] as never;

describe('the open orders\' readings, from the database', () => {
  it('asks for each order on a list once', () => {
    expect(readingIds(raw).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('puts the orders on each reading in the database\'s order, with its counts and sums', () => {
    const r = fromReadings(raw, byId, stages);
    expect(r.due.orders.map((o) => o.id)).toEqual(['a', 'b']);
    expect(r.due.ready).toBe(1);
    expect(r.readyToday).toEqual({ orders: [order('b')], remaining: 30 });
    expect(r.waiting).toEqual({ orders: [order('e')], remaining: 120, days: 3 });
    expect(r.collect.orders.map((o) => o.id)).toEqual(['b', 'e']);
    expect(r.collect.remaining).toBe(150);
  });

  it('late by tailor, as counted (no tailor last)', () => {
    expect(fromReadings(raw, byId, stages).late).toEqual([{ tailorId: 'T2', count: 1 }, { tailorId: null, count: 1 }]);
  });

  it('the workshop\'s load: a row per tailor with its stages, and the work stages in order', () => {
    const { load } = fromReadings(raw, byId, stages);
    expect(load.stageKeys).toEqual(['measurements_taken', 'cutting', 'sewing']);
    expect(load.rows).toEqual([
      { tailorId: 'T1', counts: { measurements_taken: 1, sewing: 2 }, total: 3 },
      { tailorId: null, counts: { cutting: 1 }, total: 1 },
    ]);
  });

  it('an order the page could not read is left off its list, the count stays the database\'s', () => {
    const r = fromReadings(raw, new Map([['a', order('a')]]), stages);
    expect(r.due.orders.map((o) => o.id)).toEqual(['a']);
    expect(r.due.ready).toBe(1);
  });
});
