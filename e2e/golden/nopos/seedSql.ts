import { NOPOS } from '../fixtures';
// The two people have agreed to today's texts, as one who signed up today has (LegalReacceptGate).
import { PRIVACY_VERSION, TERMS_VERSION } from '../../../src/legal/legalVersions';

const q = (v: string | number | boolean | null) =>
  v === null ? 'NULL' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v);

/** The people of the shop: an owner and a cashier (their accounts are made by seed.ts). */
export const NOPOS_PEOPLE = [
  { ...NOPOS.owner, role: 'owner' },
  { ...NOPOS.cashier, role: 'cashier' },
] as const;

/**
 * The SQL (inside seed.ts's one transaction, triggers set aside) for the
 * second men's shop: the shop with its default modules, its main branch, an
 * owner and a cashier, a customer, a cloth and a ready-made item in stock.
 */
export function noPosShopSql(uid: Record<string, string>): string {
  return `
DELETE FROM public.tenants WHERE id = ${q(NOPOS.tenantId)};
INSERT INTO public.users (id, email, display_name, terms_version, privacy_version, legal_accepted_at) VALUES
  ${NOPOS_PEOPLE.map((p) => `(${q(uid[p.email])}, ${q(p.email)}, ${q(p.name)}, ${q(TERMS_VERSION)}, ${q(PRIVACY_VERSION)}, now())`).join(',\n  ')}
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name,
  terms_version = EXCLUDED.terms_version, privacy_version = EXCLUDED.privacy_version, legal_accepted_at = EXCLUDED.legal_accepted_at;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, subscription_status, is_test, vat_number, is_tax_enabled, default_tax_rate)
VALUES (${q(NOPOS.tenantId)}, ${q(NOPOS.name)}, ${q(NOPOS.owner.email)}, ${q(uid[NOPOS.owner.email])}, '0500000006', 'active', 'active', true, '310000000000003', true, 15);
INSERT INTO public.branches (id, tenant_id, name, location, is_main)
VALUES (${q(NOPOS.branchId)}, ${q(NOPOS.tenantId)}, 'الفرع الرئيسي', 'الرياض', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id, must_change_pin) VALUES
  ${NOPOS_PEOPLE.map((p) => `(${q(p.staffId)}, ${q(NOPOS.tenantId)}, ${q(uid[p.email])}, ${q(p.name)}, ${q(p.email)}, ${q(p.role)}, 'active', ${q(NOPOS.branchId)}, false)`).join(',\n  ')};
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES (${q(NOPOS.customer.id)}, ${q(NOPOS.tenantId)}, ${q(NOPOS.customer.name)}, ${q(NOPOS.customer.phone)});
INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit, min_threshold) VALUES
  (${q(NOPOS.fabric.id)}, ${q(NOPOS.tenantId)}, ${q(NOPOS.fabric.name)}, 'NOPOS-COTTON', 'fabric', 'cotton', 'meter', 'meter', 1, 20, 0),
  (${q(NOPOS.product.id)}, ${q(NOPOS.tenantId)}, ${q(NOPOS.product.name)}, 'NOPOS-GHUTRA', 'accessories', NULL, 'piece', 'piece', 1, ${NOPOS.product.price}, 0);
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  (${q(NOPOS.tenantId)}, ${q(NOPOS.branchId)}, ${q(NOPOS.fabric.id)}, ${NOPOS.fabric.stock}),
  (${q(NOPOS.tenantId)}, ${q(NOPOS.branchId)}, ${q(NOPOS.product.id)}, ${NOPOS.product.stock});
`;
}
