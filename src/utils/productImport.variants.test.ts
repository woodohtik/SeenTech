import { describe, expect, it } from 'vitest';
import { mapProductImportHeaders, parseProductImportRows, writeProductImportRows } from './productImport';

// seen-ready-made-vertical-task.md, phase 2 item 5: the Excel import takes a size and a colour. Rows with the same
// name are one product; each size and colour is its variant, with its own SKU, barcode and price.
const reasons = { invalid: 'x', duplicateSku: 'sku', duplicateBarcode: 'bc', unknownCategory: 'cat', unknownUnit: 'u', unknownTaxType: 't' };
const categories = [{ value: 'abayas', label: 'عبايات' }];
const header = ['الاسم', 'سعر البيع', 'التصنيف', 'المقاس', 'اللون', 'الباركود'];

function fakeDb() {
  const writes: Array<{ table: string; rows: any }> = [];
  let n = 0;
  const supabase = {
    from: (table: string) => ({
      insert: (rows: any) => {
        writes.push({ table, rows });
        const one = { select: () => ({ single: () => Promise.resolve({ data: { id: `${table}-${++n}` }, error: null }) }) };
        return Object.assign(Promise.resolve({ error: null }), one);
      },
    }),
  };
  return { supabase, writes };
}

describe('the Excel import with a size and a colour', () => {
  it('finds the two columns by their Arabic or English name', () => {
    expect(mapProductImportHeaders(header)).toMatchObject({ size: 3, color: 4 });
    expect(mapProductImportHeaders(['Name', 'Size', 'Colour'])).toMatchObject({ size: 1, color: 2 });
  });

  it('the same name in another size or colour is not a duplicate; the same name, size and colour is', () => {
    const rows = parseProductImportRows([header,
      ['عباية سوداء', '250', 'عبايات', '52', 'أسود', '111'],
      ['عباية سوداء', '250', 'عبايات', '54', 'أسود', '112'],
      ['عباية سوداء', '260', 'عبايات', '56', 'كحلي', '113'],
      ['عباية سوداء', '250', 'عبايات', '52', 'أسود', '114'],
    ], mapProductImportHeaders(header), categories, new Set(), new Set(), reasons);
    expect(rows.map((r) => r.status)).toEqual(['valid', 'valid', 'valid', 'duplicate_in_file']);
    expect(rows[0].resolved).toMatchObject({ size: '52', color: 'أسود', barcode: '111' });
  });

  it('writes one product and a variant for each row, at zero stock in every branch', async () => {
    const rows = parseProductImportRows([header,
      ['عباية سوداء', '250', 'عبايات', '52', 'أسود', '111'],
      ['عباية سوداء', '260', 'عبايات', '54', 'كحلي', '112'],
      ['شماغ', '150', 'عبايات', '', '', '113'],
    ], mapProductImportHeaders(header), categories, new Set(), new Set(), reasons);
    const { supabase, writes } = fakeDb();
    const res = await writeProductImportRows(supabase, rows.filter((r) => r.status === 'valid'), [{ id: 'b1' }, { id: 'b2' }], 't1', 'bad');
    expect(res).toMatchObject({ succeeded: 3, failures: [], branchInventoryError: null });
    const items = writes.filter((w) => w.table === 'inventory_items').map((w) => w.rows);
    expect(items.map((i) => [i.name, i.price_per_unit])).toEqual([['عباية سوداء', 250], ['شماغ', 150]]);
    expect(items[0].barcode).not.toBe('111'); // the variants carry the file's barcodes
    const variants = writes.filter((w) => w.table === 'inventory_variants').map((w) => w.rows);
    expect(variants.map((v) => [v.item_id, v.name, v.options, v.barcode, v.price_override])).toEqual([
      ['inventory_items-1', '52 - أسود', { 'المقاس': '52', 'اللون': 'أسود' }, '111', null],
      ['inventory_items-1', '54 - كحلي', { 'المقاس': '54', 'اللون': 'كحلي' }, '112', 260],
    ]);
    const stock = writes.filter((w) => w.table === 'branch_inventory').flatMap((w) => w.rows);
    expect(stock.filter((s: any) => s.variant_id).map((s: any) => [s.branch_id, s.variant_id, s.quantity])).toEqual([
      ['b1', 'inventory_variants-2', 0], ['b2', 'inventory_variants-2', 0], ['b1', 'inventory_variants-3', 0], ['b2', 'inventory_variants-3', 0],
    ]);
  });
});
