import { beforeEach, describe, expect, it, vi } from 'vitest';

// A tiny stand-in for the tenant_categories table.
const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], insertError: null as null | { message: string } }));
const logError = vi.hoisted(() => vi.fn());
vi.mock('../lib/logger', () => ({ logError }));
vi.mock('../lib/supabase/client', () => {
  const chain = (filters: Record<string, unknown> = {}) => ({
    select: () => chain(filters),
    eq: (k: string, v: unknown) => chain({ ...filters, [k]: v }),
    order: async () => ({ data: db.rows.filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v)), error: null }),
    insert: (rows: Record<string, unknown>[]) => ({
      select: async () => {
        if (db.insertError) return { data: null, error: db.insertError };
        // Like PostgREST: one insert has the columns of all its rows, and a row without one of them sends
        // null -- tenant_categories.measure_kind is NOT NULL, so the whole insert is refused.
        const columns = new Set(rows.flatMap((r) => Object.keys(r)));
        if (rows.some((r) => [...columns].some((c) => !(c in r)))) {
          return { data: null, error: { code: '23502', message: 'null value in column "measure_kind" violates not-null constraint' } };
        }
        db.rows.push(...rows);
        return { data: rows, error: null };
      },
    }),
  });
  return { supabase: { from: () => chain() } };
});

import { listCategories, LEGACY_INVENTORY_CATEGORY_SEED } from './categoryService';

const SHOP = 't1';
beforeEach(() => { db.rows = []; db.insertError = null; logError.mockReset(); });

// seen-live-audit-round2-2026-12-02-task.md, M2/M3: a new shop had no inventory
// categories at all -- the form offered only fabric units, and a category added
// from it showed as «أخرى» -- and once a shop has one of its own, the standard
// ones were never added.
describe('a shop\'s inventory categories', () => {
  it('a shop with none gets the standard ones', async () => {
    const got = await listCategories(SHOP, 'inventory', LEGACY_INVENTORY_CATEGORY_SEED);
    expect(got.map((c) => c.category_key)).toEqual(LEGACY_INVENTORY_CATEGORY_SEED.map((c) => c.category_key));
  });

  it('a shop with only a category of its own still gets the standard ones, its own kept and last', async () => {
    db.rows.push({ tenant_id: SHOP, scope: 'inventory', category_key: 'custom_x', label_ar: 'شماغات', display_order: 0, is_custom: true });
    const got = await listCategories(SHOP, 'inventory', LEGACY_INVENTORY_CATEGORY_SEED);
    expect(got.map((c) => c.category_key)).toEqual([...LEGACY_INVENTORY_CATEGORY_SEED.map((c) => c.category_key), 'custom_x']);
  });

  it('the supplier list does not count: an empty inventory list is seeded even when the suppliers have theirs', async () => {
    db.rows.push({ tenant_id: SHOP, scope: 'supplier', category_key: 'fabric', label_ar: 'أقمشة', display_order: 0, is_custom: false });
    const got = await listCategories(SHOP, 'inventory', LEGACY_INVENTORY_CATEGORY_SEED);
    expect(got).toHaveLength(LEGACY_INVENTORY_CATEGORY_SEED.length);
  });

  // seen-salem-actions-inventory-task.md (golden 42 on CI): only «أقمشة» has a measure_kind in the standard
  // list, so the insert sent null for the rest and a new men's tailoring shop never got its categories.
  it('every standard row carries a measure_kind: fabric by length, the rest counted', async () => {
    const got = await listCategories(SHOP, 'inventory', LEGACY_INVENTORY_CATEGORY_SEED);
    expect(logError).not.toHaveBeenCalled();
    expect(Object.fromEntries(got.map((c) => [c.category_key, (c as { measure_kind?: string }).measure_kind]))).toMatchObject({
      fabric: 'length', ready_made: 'count', thread: 'count',
    });
  });

  it('a failed seeding is reported, not swallowed', async () => {
    db.insertError = { message: 'boom' };
    await listCategories(SHOP, 'inventory', LEGACY_INVENTORY_CATEGORY_SEED);
    expect(logError).toHaveBeenCalled();
  });
});
