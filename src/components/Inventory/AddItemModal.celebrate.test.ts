import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-first-time-celebrations-task.md, phase 2: the first fabric's «مبروك» right after the item is saved,
// never before the insert worked (its helper has its own test: celebrate.test.ts).
describe('AddItemModal: the first fabric', () => {
  it('asks right after the saved item, from the row the server returned', () => {
    const src = readFileSync('src/components/Inventory/AddItemModal.tsx', 'utf8');
    expect(src).toMatch(/if \(itemError\) throw itemError;\s*\n\s*void celebrateStockItem\(item\);/);
  });
});
