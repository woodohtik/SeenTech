import { describe, expect, it } from 'vitest';
import { cardAction, orderChips, chipMatches } from './orderCardRules';

// seen-mobile-first-task.md, phase 2: «الطلبات» on the phone -- the chips (each stage with its count, and
// «متأخر»), and the card's ONE button by the order's state.
const STATUSES = ['measurements_taken', 'cutting', 'sewing', 'embroidery', 'ironing_packaging', 'partial_delivered', 'ready', 'delivered', 'cancelled'];
const NOW = new Date('2026-12-15T09:00:00');
const order = (status: string, more: Record<string, unknown> = {}) => ({ id: status, status, deliveryDate: '2026-12-20', trackingToken: 't', ...more });

describe('cardAction', () => {
  it('ready: «تسليم», to the delivered stage (it opens «استكمال الدفع»)', () => {
    expect(cardAction(order('ready'), [], STATUSES, NOW)).toEqual({ kind: 'deliver', to: 'delivered' });
  });

  it('on its way: «الحالة التالية», to the next stage', () => {
    expect(cardAction(order('measurements_taken'), [], STATUSES, NOW)).toEqual({ kind: 'next', to: 'cutting' });
    expect(cardAction(order('sewing'), [], STATUSES, NOW)).toEqual({ kind: 'next', to: 'embroidery' });
  });

  it('late (its day passed, not ready): «رسالة للعميل», if it has a tracking link', () => {
    expect(cardAction(order('sewing', { deliveryDate: '2026-12-12' }), [], STATUSES, NOW)).toEqual({ kind: 'message' });
    expect(cardAction(order('sewing', { deliveryDate: '2026-12-12', trackingToken: null }), [], STATUSES, NOW)).toEqual({ kind: 'next', to: 'embroidery' });
  });

  it('a late order that is ready is still handed over', () => {
    expect(cardAction(order('ready', { deliveryDate: '2026-12-12' }), [], STATUSES, NOW)).toEqual({ kind: 'deliver', to: 'delivered' });
  });

  it('delivered or cancelled: no button', () => {
    expect(cardAction(order('delivered'), [], STATUSES, NOW)).toBeNull();
    expect(cardAction(order('cancelled'), [], STATUSES, NOW)).toBeNull();
  });

  it('another activity\'s stages: by their phase, not their name', () => {
    const stages = [
      { stage_key: 'design', phase: 'received' }, { stage_key: 'build', phase: 'in_progress' },
      { stage_key: 'qc_done', phase: 'ready' }, { stage_key: 'handed', phase: 'delivered' }, { stage_key: 'void', phase: 'cancelled' },
    ] as never[];
    const keys = ['design', 'build', 'qc_done', 'handed', 'void'];
    expect(cardAction(order('build'), stages, keys, NOW)).toEqual({ kind: 'next', to: 'qc_done' });
    expect(cardAction(order('qc_done'), stages, keys, NOW)).toEqual({ kind: 'deliver', to: 'handed' });
  });
});

describe('orderChips', () => {
  const orders = [order('cutting'), order('sewing'), order('sewing', { deliveryDate: '2026-12-01' }), order('ready'), order('measurements_taken')];
  const label = (k: string) => `L:${k}`;

  it('«الكل», each stage on the way that has orders (with its count), then «متأخر»', () => {
    expect(orderChips(orders, [], STATUSES, NOW, label, '')).toEqual([
      { key: 'all', label: 'L:all', count: 5 },
      { key: 'measurements_taken', label: 'L:measurements_taken', count: 1 },
      { key: 'cutting', label: 'L:cutting', count: 1 },
      { key: 'sewing', label: 'L:sewing', count: 2 },
      { key: 'ready', label: 'L:ready', count: 1 },
      { key: 'late', label: 'L:late', count: 1 },
    ]);
  });

  it('a stage with none is left out, unless it is the one chosen', () => {
    expect(orderChips(orders, [], STATUSES, NOW, label, 'embroidery').map((c) => c.key)).toContain('embroidery');
    expect(orderChips(orders, [], STATUSES, NOW, label, '').map((c) => c.key)).not.toContain('embroidery');
  });

  it('no «متأخر» chip when none is late', () => {
    expect(orderChips([order('cutting')], [], STATUSES, NOW, label, '').map((c) => c.key)).toEqual(['all', 'cutting']);
  });
});

describe('chipMatches', () => {
  it('«متأخر» keeps the late ones; a stage, its own; «الكل», all', () => {
    const late = order('sewing', { deliveryDate: '2026-12-01' });
    expect(chipMatches('late', late, [], NOW)).toBe(true);
    expect(chipMatches('late', order('sewing'), [], NOW)).toBe(false);
    expect(chipMatches('sewing', late, [], NOW)).toBe(true);
    expect(chipMatches('all', late, [], NOW)).toBe(true);
  });
});
