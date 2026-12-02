import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * seen-live-audit-round2-2026-12-02-task.md, A1: icon-only buttons a screen reader
 * announced as just «زر» -- the supplier window's close, the sales record's
 * eye, a product's edit, the permission toggles (49 of them), and the rest.
 * Every <button> on these screens has text, an aria-label or a title.
 */
const FILES = [
  'src/components/Suppliers.tsx',
  'src/components/SalesRecord.tsx',
  'src/components/SuppliersRegistry.tsx',
  'src/components/pos/PosCartPanel.tsx',
  'src/components/orders/OrdersList.tsx',
  'src/components/RolePermissionsSettings.tsx',
  'src/components/Inventory/InventoryCatalogCards.tsx',
  'src/components/Inventory/InventoryCatalogTable.tsx',
  'src/components/Inventory/ProductFormFields.tsx',
  'src/components/Inventory/InventoryAdjustment.tsx',
  'src/components/Inventory/ProductVariantsSection.tsx',
];

/** The end of a JSX opening tag, skipping `=>` and `>` inside {…} and strings. */
function openTagEnd(s: string, i: number): number {
  let depth = 0;
  let q: string | null = null;
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; }
    else if (depth === 0 && (c === '"' || c === "'" || c === '`')) q = c;
    else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return i;
  }
  return -1;
}

function unnamedButtons(src: string): number[] {
  const out: number[] = [];
  for (const m of src.matchAll(/<button\b/g)) {
    const start = m.index! + m[0].length;
    const end = openTagEnd(src, start);
    const attrs = src.slice(start, end);
    if (/aria-label|aria-labelledby|title=/.test(attrs)) continue;
    const inner = src.slice(end + 1, src.indexOf('</button>', end));
    const text = inner.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/<[^>]*?\/>/g, '').replace(/<[^>]+>/g, '');
    if (/[\w\u0600-\u06FF]/.test(text)) continue;
    out.push(src.slice(0, m.index).split('\n').length);
  }
  return out;
}

describe('buttons on the audited screens have a name', () => {
  for (const f of FILES) {
    it(f, () => expect(unnamedButtons(readFileSync(f, 'utf8'))).toEqual([]));
  }
  it('the toggles say they are switches and whether they are on', () => {
    expect(readFileSync('src/components/RolePermissionsSettings.tsx', 'utf8')).toContain('role="switch" aria-checked={isEnabled}');
    expect(readFileSync('src/components/Inventory/ProductFormFields.tsx', 'utf8')).toContain('role="switch" aria-checked={!!formData.showInPos}');
  });
});
