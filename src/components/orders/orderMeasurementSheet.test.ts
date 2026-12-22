import { describe, expect, it } from 'vitest';
import { orderSheetPieces } from './orderMeasurementSheet';
import type { Order } from '../../types';

// seen-order-sheet-untaxed-invoice-task.md, question 5 and phase 3: the
// order's pieces for its measurement sheet -- the same from the order's
// details and from the orders list.
const order = (items: (Partial<Order['items'][number]> & { measurements?: object })[]): Order => ({ id: 'o1', items } as unknown as Order);

describe('orderSheetPieces', () => {
  it('a piece per tailored line: its own measurements, its options, its name, its extras', () => {
    const pieces = orderSheetPieces(order([
      { garmentType: 'ثوب', quantity: 1, price: 100, measurements: { length: 140 }, collarType: 'mandarin', additions: 'جيب إضافي', embroidery: ' ' },
      { name: 'قماش', quantity: 3, price: 30 },
      { garmentType: 'ثوب شتوي', quantity: 1, price: 120, measurements: { length: 150 }, attributes: { collarTip: 'round' } },
    ]), { length: 999 });
    expect(pieces).toEqual([
      { values: { length: 140, collarType: 'mandarin' }, name: 'ثوب', extras: ['جيب إضافي'] },
      { values: { length: 150, collarTip: 'round' }, name: 'ثوب شتوي', extras: [] },
    ]);
  });

  // seen-order-inline-customer-task.md, item 15: the photos of «إضافات أخرى» go with their piece (three at most).
  it('a piece\'s photos of its additions go with it', () => {
    const pieces = orderSheetPieces(order([
      { garmentType: 'ثوب', quantity: 1, price: 100, measurements: { length: 140 }, additions: 'جيب', attributes: { additions_images: ['t/o/1.webp', 't/o/2.webp', 't/o/3.webp', 't/o/4.webp', 7] } as any },
      { garmentType: 'ثوب', quantity: 1, price: 100, measurements: { length: 141 }, attributes: { additions_images: 'x' } },
    ]), null);
    expect(pieces[0]).toEqual({ values: { length: 140 }, name: 'ثوب', extras: ['جيب'], photos: ['t/o/1.webp', 't/o/2.webp', 't/o/3.webp'] });
    expect(pieces[1]).not.toHaveProperty('photos');
  });

  it('a line with options but no measurements of its own takes the order\'s', () => {
    expect(orderSheetPieces(order([{ garmentType: 'ثوب', quantity: 1, price: 100, closureType: 'snaps' }]), { length: 140, fieldNotes: { length: 'قصير' } }))
      .toEqual([{ values: { length: 140, fieldNotes: { length: 'قصير' }, closureType: 'snaps' }, name: 'ثوب', extras: [] }]);
  });

  it('no tailored line: the order\'s measurements as one piece', () => {
    expect(orderSheetPieces(order([{ name: 'قماش', quantity: 2, price: 30 }]), { length: 140 })).toEqual([{ values: { length: 140 }, name: '', extras: [] }]);
  });

  it('nothing to measure: no piece', () => {
    expect(orderSheetPieces(order([{ name: 'قماش', quantity: 2, price: 30 }]), null)).toEqual([]);
    expect(orderSheetPieces(order([{ name: 'قماش', quantity: 2, price: 30 }]), {})).toEqual([]);
    expect(orderSheetPieces({ id: 'o2' } as unknown as Order, undefined)).toEqual([]);
  });

  it('an unset option is not an option', () => {
    expect(orderSheetPieces(order([{ garmentType: 'ثوب', quantity: 1, price: 1, collarType: '' }]), null)).toEqual([]);
  });
});
