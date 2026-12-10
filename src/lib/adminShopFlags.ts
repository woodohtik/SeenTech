/**
 * Flags on the platform admin's shop list
 * (seen-superadmin-audit-2026-12-10-task.md, phase 2 items 3-4).
 * Only flags: nothing here changes a shop. A test shop is marked in the
 * database (tenants.is_test) by the founder, from the read-only list
 * scripts/admin/list-test-shop-candidates.ts prints.
 */

const TEST_EMAIL = /\+(test|qaverify|5|saleem)[^@]*@/i;
const TEST_NAME = /تست|اختبار|\btest\b/i;

export function isTestShopCandidate(shop: { ownerEmail?: string | null; name?: string | null }): boolean {
  return TEST_EMAIL.test(shop.ownerEmail ?? '') || TEST_NAME.test(shop.name ?? '');
}

const normName = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const normEmail = (s: string) => s.trim().toLowerCase().replace(/\+[^@]*@/, '@');
/** The last 9 digits: 0501234567 and +966 50 123 4567 are the same phone. */
const normPhone = (s: string) => {
  const digits = s.replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : '';
};

/** The ids of shops whose name, email or phone is another shop's too («محتمل مكرر»). */
export function duplicateShopIds(shops: { id: string; name?: string | null; ownerEmail?: string | null; phone?: string | null }[]): Set<string> {
  const seen = new Map<string, string[]>();
  const add = (key: string, id: string) => {
    if (!key) return;
    const ids = seen.get(key) ?? [];
    ids.push(id);
    seen.set(key, ids);
  };
  for (const s of shops) {
    add(`n:${normName(s.name ?? '')}`, s.id);
    if (s.ownerEmail) add(`e:${normEmail(s.ownerEmail)}`, s.id);
    add(`p:${normPhone(s.phone ?? '')}`.replace(/^p:$/, ''), s.id);
  }
  const out = new Set<string>();
  for (const [key, ids] of seen) if (key !== 'n:' && ids.length > 1) ids.forEach((id) => out.add(id));
  return out;
}
