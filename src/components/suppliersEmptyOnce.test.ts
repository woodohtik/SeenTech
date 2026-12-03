import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round3-2026-12-03-task.md T4: with no suppliers the page
// said «لا يوجد موردين» twice, once in the table and once under it. The page
// says it once, under the table, on a phone and on a wide screen alike.
describe('suppliers with none yet', () => {
  it('the table itself has no empty message', () => {
    expect(readFileSync('src/components/SuppliersRegistry.tsx', 'utf8')).not.toContain('no_suppliers_registered');
  });
  it('the page has exactly one', () => {
    const page = readFileSync('src/components/Suppliers.tsx', 'utf8');
    expect(page.split('no_suppliers_registered').length - 1).toBe(1);
  });
});
