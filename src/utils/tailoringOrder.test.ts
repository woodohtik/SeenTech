import { describe, expect, it } from 'vitest';
import {
  computeLineFabric,
  computeTailoringTotals,
  cuttingFabricLines,
  isFabricDeductionDue,
  isFabricReviewOffered,
  fabricFromContentUnit,
  fabricInContentUnit,
  lineToServerItem,
  orderItemRowToLine,
  resolveTailoringTax,
  type TailoringTax,
} from './tailoringOrder';

const exclusive: TailoringTax = { enabled: true, vatRatePercentage: 15, taxType: 'exclusive' };

describe('resolveTailoringTax', () => {
  it('defaults to exclusive 15% and follows the VAT number when no settings are stored', () => {
    expect(resolveTailoringTax({ vat_number: '300000000000003' })).toEqual(exclusive);
    expect(resolveTailoringTax({ vat_number: '  ' }).enabled).toBe(false);
    expect(resolveTailoringTax(null).enabled).toBe(false);
  });

  it('reads the stored settings', () => {
    const tax = resolveTailoringTax({
      vat_number: '300000000000003',
      tax_settings: { enabled: false, vatRate: 5, tailoringTaxType: 'inclusive' },
    });
    expect(tax).toEqual({ enabled: false, vatRatePercentage: 5, taxType: 'inclusive' });
  });
});

describe('computeTailoringTotals', () => {
  const items = [{ price: 200, quantity: 3 }, { price: '150', quantity: '1' }];

  it('multiplies the piece price by the number of pieces', () => {
    const totals = computeTailoringTotals(items, 0, exclusive);
    expect(totals).toMatchObject({ itemsTotal: 750, discount: 0, subtotal: 750, vat: 112.5, total: 862.5, taxRate: 15 });
  });

  it('takes the discount off what the customer pays (as the POS does, P1.1) and never below zero', () => {
    expect(computeTailoringTotals(items, 50, exclusive)).toMatchObject({ discount: 50, subtotal: 706.52, vat: 105.98, total: 812.5 });
    expect(computeTailoringTotals(items, 9999, exclusive)).toMatchObject({ discount: 862.5, total: 0 });
    expect(computeTailoringTotals(items, -20, exclusive).discount).toBe(0);
  });

  it('inclusive prices already contain the tax', () => {
    const totals = computeTailoringTotals([{ price: 115, quantity: 2 }], 0, { ...exclusive, taxType: 'inclusive' });
    expect(totals).toMatchObject({ subtotal: 200, vat: 30, total: 230, taxRate: 15 });
  });

  it('charges no tax when it is off or exempt', () => {
    expect(computeTailoringTotals(items, 0, { ...exclusive, enabled: false })).toMatchObject({ vat: 0, total: 750, taxRate: 0 });
    expect(computeTailoringTotals(items, 0, { ...exclusive, taxType: 'exempt' })).toMatchObject({ vat: 0, total: 750, taxRate: 0 });
  });
});

describe('computeLineFabric', () => {
  it('three pieces at 3.80 m take 11.40 m', () => {
    expect(computeLineFabric({ perPieceMeters: 3.8, quantity: 3 })).toEqual({
      perPieceMeters: 3.8, computedMeters: 11.4, totalMeters: 11.4, isManual: false, consumedMeters: 11.4,
    });
  });

  it('a typed total replaces the computed one and is flagged', () => {
    const line = computeLineFabric({ perPieceMeters: 3.8, quantity: 3, isManual: true, manualMeters: 10.5 });
    expect(line).toMatchObject({ computedMeters: 11.4, totalMeters: 10.5, isManual: true, consumedMeters: 10.5 });
  });

  it('a typed total still counts when there is no estimate', () => {
    const line = computeLineFabric({ perPieceMeters: null, quantity: 2, isManual: true, manualMeters: 7 });
    expect(line).toMatchObject({ computedMeters: null, totalMeters: 7, isManual: true, consumedMeters: 7 });
  });

  it('without an estimate or a typed total nothing is saved for deduction', () => {
    expect(computeLineFabric({ perPieceMeters: null, quantity: 2 })).toMatchObject({
      totalMeters: null, isManual: false, consumedMeters: 0,
    });
  });

  it('external cloth shows the estimate but saves nothing to deduct', () => {
    const line = computeLineFabric({ perPieceMeters: 3.8, quantity: 2, isExternal: true, isManual: true, manualMeters: 5 });
    expect(line).toMatchObject({ computedMeters: 7.6, totalMeters: 7.6, isManual: false, consumedMeters: 0 });
  });

  it('treats a missing or fractional piece count as whole pieces, at least one', () => {
    expect(computeLineFabric({ perPieceMeters: 3.8, quantity: '' }).computedMeters).toBe(3.8);
    expect(computeLineFabric({ perPieceMeters: 3.8, quantity: 2.9 }).computedMeters).toBe(7.6);
  });
});

describe('fabric in the cloth\'s own unit', () => {
  it('converts meters to yards and back for cloth bought by the yard', () => {
    expect(fabricInContentUnit(11.4, 'yard')).toBe(12.47);
    expect(fabricFromContentUnit(12.5, 'yard')).toBe(11.43);
  });

  it('leaves meters alone otherwise', () => {
    expect(fabricInContentUnit(11.4, 'meter')).toBe(11.4);
    expect(fabricInContentUnit(11.4, null)).toBe(11.4);
    expect(fabricFromContentUnit(11.4, undefined)).toBe(11.4);
  });
});

describe('a line to and from order_items', () => {
  const line = {
    garmentType: 'ثوب', fabric: 'قطن', fabricId: 'f-1', quantity: 3, price: 200, consumedMeters: 11.4,
    fabricManual: true, fabricPerPieceMeters: 3.8, collarType: 'classic', closureType: 'buttons',
    additions: 'جيب إضافي', attributes: { color: 'white' },
  };

  it('sends pieces, the fabric figure and the style columns', () => {
    expect(lineToServerItem(line)).toMatchObject({
      garment_type: 'ثوب', fabric: 'قطن', fabric_id: 'f-1', quantity: 3, price: 200, consumed_meters: 11.4,
      collar_type: 'classic', closure_type: 'buttons', additions: 'جيب إضافي', cuff_type: '',
      attributes: { color: 'white', quantityUnit: 'piece', fabricManual: true, fabricPerPieceMeters: 3.8 },
    });
  });

  // seen-order-inline-customer-task.md, item 14: the photos of «إضافات أخرى» ride in the piece's attributes, both ways.
  it('the additions\' photos are sent in attributes and read back', () => {
    const photos = ['t/o/1.webp', 't/o/2.webp'];
    expect(lineToServerItem({ ...line, attributes: { additions_images: photos } }).attributes).toMatchObject({ additions_images: photos });
    expect(orderItemRowToLine({ id: 'r', attributes: { additions_images: photos } }).attributes).toEqual({ additions_images: photos });
  });

  it('never sends a fractional or empty piece count', () => {
    expect(lineToServerItem({ ...line, quantity: 2.9 }).quantity).toBe(2);
    expect(lineToServerItem({ ...line, quantity: '' }).quantity).toBe(1);
  });

  it('reads a stored row back as the line the screens expect, with its measurement snapshot', () => {
    const back = orderItemRowToLine({
      id: 'row-1', type: 'custom', name: 'ثوب', garment_type: 'ثوب', fabric: 'قطن', fabric_id: 'f-1',
      quantity: '3', price: '200', consumed_meters: '11.4', collar_type: 'classic', cuff_type: null,
      attributes: { quantityUnit: 'piece', fabricManual: true, fabricPerPieceMeters: 3.8 },
      measurements: { length: 145 }, status: 'measurements_taken', status_key: 'measurements_taken',
    });
    expect(back).toMatchObject({
      id: 'row-1', type: 'custom', garmentType: 'ثوب', fabric: 'قطن', fabricId: 'f-1', quantity: 3, price: 200,
      consumedMeters: 11.4, quantityUnit: 'piece', fabricManual: true, collarType: 'classic',
      measurements: { length: 145 },
    });
    expect(back).not.toHaveProperty('cuffType');
  });
});

describe('isFabricDeductionDue', () => {
  it('is due when an order first reaches cutting', () => {
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'cutting' })).toBe(true);
  });

  it('is due once when an order skips cutting for a later stage', () => {
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'sewing' })).toBe(true);
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'delivered' })).toBe(true);
  });

  it('is not due again once deducted, or for an order already past cutting', () => {
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'cutting', fabricDeductedAt: '2026-11-19T10:00:00Z' })).toBe(false);
    expect(isFabricDeductionDue({ currentStatus: 'cutting', targetStatus: 'sewing' })).toBe(false);
    expect(isFabricDeductionDue({ currentStatus: 'sewing', targetStatus: 'cutting' })).toBe(false);
  });

  it('stays due for a tailoring-kind order until something was actually deducted', () => {
    // It reached cutting with no fabric figure, so the server left it unstamped.
    expect(isFabricDeductionDue({ currentStatus: 'cutting', targetStatus: 'sewing', kind: 'tailoring' })).toBe(true);
    expect(isFabricDeductionDue({
      currentStatus: 'cutting', targetStatus: 'sewing', kind: 'tailoring', fabricDeductedAt: '2026-11-19T10:00:00Z',
    })).toBe(false);
    expect(isFabricDeductionDue({ currentStatus: 'cutting', targetStatus: 'cancelled', kind: 'tailoring' })).toBe(false);
  });

  it('is never due for a cancellation or a stage before cutting', () => {
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'cancelled' })).toBe(false);
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'measurements_taken' })).toBe(false);
  });
});

describe('cuttingFabricLines', () => {
  it('keeps both lines on the same cloth and keys each by its own row', () => {
    const lines = cuttingFabricLines([
      { id: 'row-1', fabric: 'قطن', fabricId: 'f-1', garmentType: 'ثوب', quantity: 3, consumedMeters: 11.4 },
      { id: 'row-2', fabric: 'قطن', fabricId: 'f-1', garmentType: 'ثوب', quantity: 1, consumedMeters: 3.8 },
    ]);
    expect(lines.map((l) => [l.lineKey, l.fabricId, l.meters, l.pieces])).toEqual([
      ['row-1', 'f-1', 11.4, 3],
      ['row-2', 'f-1', 3.8, 1],
    ]);
  });

  it("leaves out the customer's own cloth and lines with no stock item", () => {
    const lines = cuttingFabricLines([
      { fabric: 'custom', fabricId: '', quantity: 1, consumedMeters: 5 },
      { fabric: 'قماش قديم', quantity: 2, consumedMeters: 2 },
      { fabric: 'صوف', fabricId: 'f-2', quantity: 2 },
    ]);
    expect(lines).toEqual([
      { lineKey: 'idx-2', fabricId: 'f-2', fabricName: 'صوف', garmentType: '', pieces: 2, meters: 0 },
    ]);
    expect(cuttingFabricLines(undefined)).toEqual([]);
  });
});

// seen-cutting-fabric-pos-orders-fix-task.md
describe('a thobe sold from the POS, at cutting', () => {
  it('cloth taken at the sale: the window is not forced, it is offered once', () => {
    const sold = { kind: 'pos_sale', fabricDeductedAt: '2026-11-25T10:00:00Z' };
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'cutting', ...sold })).toBe(false);
    expect(isFabricReviewOffered({ currentStatus: 'measurements_taken', targetStatus: 'cutting', ...sold })).toBe(true);
    expect(isFabricReviewOffered({ currentStatus: 'cutting', targetStatus: 'sewing', ...sold })).toBe(false);
  });

  it('no cloth taken at the sale: due like a tailoring order (question 2)', () => {
    expect(isFabricDeductionDue({ currentStatus: 'measurements_taken', targetStatus: 'cutting', kind: 'pos_sale' })).toBe(true);
    expect(isFabricReviewOffered({ currentStatus: 'measurements_taken', targetStatus: 'cutting', kind: 'pos_sale' })).toBe(false);
  });

  it('other orders are never offered the optional window', () => {
    expect(isFabricReviewOffered({ currentStatus: 'measurements_taken', targetStatus: 'cutting', kind: 'tailoring', fabricDeductedAt: 'x' })).toBe(false);
    expect(isFabricReviewOffered({ currentStatus: 'measurements_taken', targetStatus: 'cutting', fabricDeductedAt: 'x' })).toBe(false);
  });

  it('each line carries what it took at the sale', () => {
    const line = orderItemRowToLine({ id: 'l1', type: 'custom', fabric_id: 'f1', fabric: 'قطن', quantity: 1, consumed_meters: 3.5, fabric_taken_meters: 3.5 } as any);
    expect(cuttingFabricLines([line])[0]).toMatchObject({ lineKey: 'l1', meters: 3.5, takenMeters: 3.5 });
  });
});

describe('the new style groups on an order line (seen-measurement-templates-task.md, phase 5)', () => {
  it('ride in attributes, and read back as the line\'s own keys', () => {
    const item = lineToServerItem({ garmentType: 'ثوب', fabric: 'قطن', quantity: 1, price: 100, collarTip: 'round', jabzorShape: 'c_ab12cd', closureType: 'snaps' });
    expect(item.attributes).toMatchObject({ collarTip: 'round', jabzorShape: 'c_ab12cd' });
    expect(item.closure_type).toBe('snaps');
    expect(item).not.toHaveProperty('collarTip');
    const line = orderItemRowToLine({ id: 'i1', garment_type: 'ثوب', quantity: 1, price: 100, attributes: item.attributes, closure_type: 'snaps' });
    expect(line).toMatchObject({ collarTip: 'round', jabzorShape: 'c_ab12cd', closureType: 'snaps' });
  });
  it('an empty choice is not stored', () => {
    const item = lineToServerItem({ garmentType: 'ثوب', fabric: 'قطن', quantity: 1, price: 100, collarTip: '' });
    expect(item.attributes).not.toHaveProperty('collarTip');
  });
});

describe('computeTailoringTotals with offers (seen-promotional-offers-task.md)', () => {
  it('3 thobes × 150 inclusive, the third free: 300, the offer 150', () => {
    const r = computeTailoringTotals([{ price: 150, quantity: 3 }], 0, { enabled: true, taxType: 'inclusive', vatRatePercentage: 15 }, [150]);
    expect(r.total).toBe(300);
    expect(r.offerDiscount).toBe(150);
  });
});
