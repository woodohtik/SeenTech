/**
 * «سين للخياطة», the shop shown to customers (seen-showcase-shop-task.md, phase 5), in CI's throw-away database:
 * the shop as the founder leaves it (scripts/demo/README.md) -- a test shop marked «محل عرض», tax inclusive with
 * a made-up VAT number, two branches, the owner and the six without PIN -- then filled by the script's own SQL,
 * exactly as `--profile showcase` fills it. 44-showcase.spec.ts walks the demo on it.
 */
import { loadData } from '../../../scripts/demo/showcase/plan';
import { showcaseSeedSql } from '../../../scripts/demo/showcase/showcaseSql';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../../src/legal/legalVersions';

const id = (tail: string) => `0e000044-0000-4000-8000-${tail.padStart(12, '0')}`;
const q = (v: string | null) => (v === null ? 'NULL' : `'${v.replace(/'/g, "''")}'`);
const names = loadData().staff;

export const SHOWCASE = {
  tenantId: id('1'),
  name: 'سين للخياطة',
  mainBranch: { id: id('b1'), name: 'فرع العليا' },
  secondBranch: { id: id('b2'), name: 'فرع النسيم' },
  vatNumber: '320000000000003',
  people: [
    { role: 'owner', staffId: id('c0'), email: 'owner-showcase@golden.test', name: 'نعمان المالك', branch: 'main' },
    { role: 'manager', staffId: id('c1'), email: 'manager-showcase@golden.test', name: names.manager, branch: 'main' },
    { role: 'branch_manager', staffId: id('c2'), email: 'branch-showcase@golden.test', name: names.branch_manager, branch: 'second' },
    { role: 'cashier', staffId: id('c3'), email: 'cashier-showcase@golden.test', name: names.cashier, branch: 'main' },
    { role: 'accountant', staffId: id('c4'), email: 'accountant-showcase@golden.test', name: names.accountant, branch: 'main' },
    { role: 'warehouse_manager', staffId: id('c5'), email: 'warehouse-showcase@golden.test', name: names.warehouse_manager, branch: 'main' },
    { role: 'tailor', staffId: id('c6'), email: 'tailor-showcase@golden.test', name: names.tailor, branch: 'main' },
  ],
} as const;

/** The shop and its people (inside seed.ts's transaction, triggers set aside); no data: the script fills it. */
export function showcaseShopSql(uid: Record<string, string>): string {
  const S = SHOWCASE;
  const owner = S.people[0];
  return `
DELETE FROM public.tenants WHERE id = ${q(S.tenantId)};
INSERT INTO public.users (id, email, display_name, terms_version, privacy_version, legal_accepted_at) VALUES
  ${S.people.map((p) => `(${q(uid[p.email])}, ${q(p.email)}, ${q(p.name)}, ${q(TERMS_VERSION)}, ${q(PRIVACY_VERSION)}, now())`).join(',\n  ')}
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name,
  terms_version = EXCLUDED.terms_version, privacy_version = EXCLUDED.privacy_version, legal_accepted_at = EXCLUDED.legal_accepted_at;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, subscription_status, is_test, is_showcase, vertical,
                            is_trial, trial_started_at, trial_ends_at, vat_number, is_tax_enabled, default_tax_rate, tax_settings)
VALUES (${q(S.tenantId)}, ${q(S.name)}, ${q(owner.email)}, ${q(uid[owner.email])}, '0500000044', 'active', 'trial', true, true, 'mens_tailoring',
        -- On a trial, its 90 days extended (README step 2): the counter is there for any other shop, hidden here.
        true, now(), now() + interval '90 days', ${q(S.vatNumber)}, true, 15, '{"enabled": true, "tailoringTaxType": "inclusive", "vatRate": 15}'::jsonb);
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  (${q(S.mainBranch.id)}, ${q(S.tenantId)}, ${q(S.mainBranch.name)}, 'الرياض', true),
  (${q(S.secondBranch.id)}, ${q(S.tenantId)}, ${q(S.secondBranch.name)}, 'الرياض', false);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id, must_change_pin) VALUES
  ${S.people.map((p) => `(${q(p.staffId)}, ${q(S.tenantId)}, ${q(uid[p.email])}, ${q(p.name)}, ${q(p.email)}, ${q(p.role)}, 'active', ${q(p.branch === 'main' ? S.mainBranch.id : S.secondBranch.id)}, false)`).join(',\n  ')};
`;
}

/** Then the script's own fill, in a transaction of its own (its own now(), triggers on). */
export const showcaseFillSql = () => showcaseSeedSql(SHOWCASE.tenantId, { reset: false });
