/**
 * "محل الاختبار الآلي" -- the test shop the golden paths run against
 * (seen-stability-guardrails-task.md, question 3).
 *
 * It exists only in a local, throw-away Supabase started by CI (`supabase
 * start`) -- never on staging or production, so no account is created on a
 * real service and no real data is touched. seed.ts builds it from nothing
 * before every run. The password is a test value for that local database
 * only.
 */
export const TEST_PASSWORD = 'Golden-Path-Test-1';

export const SHOP = {
  tenantId: '0e000000-0000-4000-8000-000000000001',
  branchId: '0e000000-0000-4000-8000-0000000000b1',
  name: 'محل الاختبار الآلي',
  vatNumber: '310000000000003',
} as const;

export const STAFF = {
  owner: { staffId: '0e000000-0000-4000-8000-0000000000c1', email: 'owner@golden.test', name: 'صاحب المحل', role: 'owner' },
  cashier: { staffId: '0e000000-0000-4000-8000-0000000000c2', email: 'cashier@golden.test', name: 'الكاشير', role: 'cashier' },
  tailor: { staffId: '0e000000-0000-4000-8000-0000000000c3', email: 'tailor@golden.test', name: 'الخياط', role: 'tailor' },
  // seen-reports-by-role-study.md, ف4: the stock and suppliers reports, nothing else.
  warehouse: { staffId: '0e000000-0000-4000-8000-0000000000c4', email: 'warehouse@golden.test', name: 'أمين المخزن', role: 'warehouse_manager' },
  // seen-reports-by-role-study.md, phase 3: «تشغيل اليوم».
  manager: { staffId: '0e000000-0000-4000-8000-0000000000c5', email: 'manager@golden.test', name: 'المدير', role: 'manager' },
  accountant: { staffId: '0e000000-0000-4000-8000-0000000000c6', email: 'accountant@golden.test', name: 'المحاسب', role: 'accountant' },
} as const;

/** The platform's own admin, for its pages (seen-superadmin-audit-2026-12-10-task.md, phase 5): a saas_users row, no shop. */
export const SUPER_ADMIN = { email: 'superadmin@golden.test', name: 'مدير المنصة للاختبار' } as const;

export const CUSTOMER = { id: '0e000000-0000-4000-8000-0000000000e1', name: 'عميل الاختبار', phone: '0501111111' } as const;

export const FABRIC = { id: '0e000000-0000-4000-8000-0000000000f1', name: 'قطن الاختبار', stock: 100 } as const;

/** A ready-made item for the POS: 50 SAR before VAT, 10 in stock. */
export const PRODUCT = { id: '0e000000-0000-4000-8000-0000000000f2', name: 'شماغ الاختبار', price: 50, stock: 10 } as const;

/**
 * A second men's tailoring shop, for the path of a shop without the selling
 * screen (seen-remove-pos-mens-tailoring-task.md, phase 6). It is seeded as
 * every men's shop was before the lock, with the selling screen; the path
 * sells from it once, then locks it as the lock does.
 */
const nopos = (tail: string) => `0e000006-0000-4000-8000-${tail.padStart(12, '0')}`;
export const NOPOS = {
  tenantId: nopos('1'),
  branchId: nopos('b1'),
  name: 'محل الاختبار بدون نقطة بيع',
  owner: { staffId: nopos('c1'), email: 'owner-nopos@golden.test', name: 'مالك المحل الثاني' },
  cashier: { staffId: nopos('c2'), email: 'cashier-nopos@golden.test', name: 'كاشير المحل الثاني' },
  customer: { id: nopos('e1'), name: 'عميل المحل الثاني', phone: '0506666661' },
  fabric: { id: nopos('f1'), name: 'قطن المحل الثاني', stock: 100 },
  /** A ready-made item: 50 SAR before VAT, 10 in stock. */
  product: { id: nopos('f2'), name: 'غترة المحل الثاني', price: 50, stock: 10 },
} as const;
