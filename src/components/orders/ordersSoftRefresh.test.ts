import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round5-2026-12-03-task.md, T2: after «تم إضافة الطلب بنجاح»
// the whole orders page went back to its loading skeleton for 3 to 6 seconds,
// with the new order already in the list. Only the first load shows it now.
describe('the orders page after a save', () => {
  it('shows the loading skeleton on its first load only', () => {
    const src = readFileSync('src/components/Orders.tsx', 'utf8');
    const at = src.indexOf('const fetchAll = async () => {');
    expect(src.slice(at, at + 200)).toMatch(/if \(!listLoadedOnce\.current\) setIsLoading\(true\)/);
  });
});
