import { describe, expect, it } from 'vitest';
import { repeatOrderLines } from './repeatOrder';

// seen-open-verticals-task.md, wave 3 (item 8): «كرر الطلب» -- the same lines
// for the same organisation: piece, quantity, price, fabric, fields and sizes.
describe('repeatOrderLines', () => {
  const items = [
    { type: 'custom', garmentType: 'قميص', quantity: 60, price: 50, fabric: 'قطن', fabricId: 'f1', consumedMeters: 88.5,
      attributes: { uniform_type: 'مدرسي', size_matrix: [{ size: 'S', qty: 10, meters: 1.3 }] }, measurements: { chest: 90 }, status: 'delivered' },
    { type: 'ready_made', name: 'توصيل', quantity: 1, price: 100, itemId: 's1' },
  ];
  it('a garment line as it was, without its stage or measurements', () => {
    expect(repeatOrderLines(items)).toEqual([{
      garmentType: 'قميص', quantity: 60, price: 50, fabric: 'قطن', fabricId: 'f1', consumedMeters: 88.5, fabricManual: true,
      attributes: { uniform_type: 'مدرسي', size_matrix: [{ size: 'S', qty: 10, meters: 1.3 }] },
    }]);
  });
  it('the customer fabric stays the customer fabric, with no metres', () => {
    expect(repeatOrderLines([{ type: 'custom', garmentType: 'ثوب', quantity: 1, price: 1, fabric: 'custom', fabricId: '' }])[0])
      .toMatchObject({ fabric: 'custom', fabricId: '', consumedMeters: 0, fabricManual: false });
  });
  it('an order with no garment lines gives none', () => expect(repeatOrderLines([items[1]])).toEqual([]));
});
