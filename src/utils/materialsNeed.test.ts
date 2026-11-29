import { describe, expect, it } from 'vitest';
import { materialsNeed, shortagePurchaseLines } from './materialsNeed';

// seen-open-verticals-task.md, wave 3 (item 7): what the whole order needs
// before cutting -- each line's cloth, and each piece's components x its
// pieces -- against the stock, and a purchase order for what is short.
const lines = [
  { garmentType: 'قميص', quantity: 60, fabricId: 'cotton', consumedMeters: 88.5 },
  { garmentType: 'قميص', quantity: 20, fabricId: 'cotton', consumedMeters: 30 },
  { garmentType: 'بنطلون', quantity: 10, fabricId: '', consumedMeters: 0 },
];
const components = [{ garment_type: 'قميص', item_id: 'buttons', quantity: 6 }, { garment_type: 'بنطلون', item_id: 'zip', quantity: 1 }];
const items = {
  cotton: { name: 'قطن', unit: 'roll', conversion_rate: 50 },
  buttons: { name: 'أزرار', unit: 'piece', conversion_rate: 1 },
  zip: { name: 'سحاب', unit: 'piece', conversion_rate: 1 },
};
const stock = { cotton: 100, buttons: 500, zip: 40 };

describe('materialsNeed', () => {
  const need = materialsNeed(lines, components, items, stock);
  it('the cloth of every line on that cloth: 118.5 m of cotton, 18.5 short', () => {
    expect(need.find((n) => n.itemId === 'cotton')).toEqual({ itemId: 'cotton', name: 'قطن', needed: 118.5, available: 100, short: 18.5 });
  });
  it("each piece's components x its pieces: 480 buttons (enough), 10 zips", () => {
    expect(need.find((n) => n.itemId === 'buttons')).toMatchObject({ needed: 480, short: 0 });
    expect(need.find((n) => n.itemId === 'zip')).toMatchObject({ needed: 10, available: 40, short: 0 });
  });
  it('the short ones first', () => expect(need[0].itemId).toBe('cotton'));
});

describe('shortagePurchaseLines', () => {
  it("what is short, in the item's purchase unit, rounded up: 18.5 m = 1 roll of 50", () => {
    expect(shortagePurchaseLines(materialsNeed(lines, components, items, stock), items)).toEqual([
      { item_id: 'cotton', name: 'قطن', quantity: 1, unit: 'roll', conversion_rate: 50, base_quantity: 50, price_per_unit: 0, total: 0 },
    ]);
  });
});
