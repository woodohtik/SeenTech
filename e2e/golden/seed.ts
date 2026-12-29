/**
 * Builds "محل الاختبار الآلي" from nothing in the local test database
 * (seen-stability-guardrails-task.md, question 3) -- run before every golden
 * run:  npx tsx e2e/golden/seed.ts
 *
 * The users through the auth admin API (as GoTrue makes them); the shop's
 * rows as SQL through the local database's superuser, with triggers set aside
 * for that one transaction (as supabase/tests/*.sql set up theirs) -- the
 * guard that lets only an owner make an owner is right for people, not for
 * building a test shop. Anything left from an earlier run is removed first.
 */
import { execFileSync } from 'node:child_process';
import { db } from './db';
import { CUSTOMER, FABRIC, NOPOS, PRODUCT, SHOP, STAFF, SUPER_ADMIN, TEST_PASSWORD } from './fixtures';
import { NOPOS_PEOPLE, noPosShopSql } from './nopos/seedSql';
import { VERTICAL_SHOPS } from './verticals/shops';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../src/legal/legalVersions';
import { verticalShopsSql } from './verticals/seedSql';
import { SHOWCASE, showcaseFillSql, showcaseShopSql } from './showcase/seedSql';

const q = (v: string | number | boolean | null) =>
  v === null ? 'NULL' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v);

function runSql(sql: string): void {
  // Inside the local database's container, as its superuser (only a superuser
  // may set triggers aside). CI names the container (GOLDEN_DB_CONTAINER).
  const container = process.env.GOLDEN_DB_CONTAINER;
  if (!container) throw new Error('GOLDEN_DB_CONTAINER is needed (docker ps --filter name=supabase_db_)');
  execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], {
    input: sql, stdio: ['pipe', 'pipe', 'inherit'],
  });
}

async function main() {
  const sb = db();

  // Users: remove the earlier ones, make them again.
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  for (const u of list?.users ?? []) if (u.email?.endsWith('@golden.test')) await sb.auth.admin.deleteUser(u.id);
  const uid = {} as Record<keyof typeof STAFF, string>;
  for (const key of Object.keys(STAFF) as Array<keyof typeof STAFF>) {
    const s = STAFF[key];
    const { data: created, error } = await sb.auth.admin.createUser({ email: s.email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name: s.name } });
    if (error || !created.user) throw new Error(`user ${s.email}: ${JSON.stringify(error)}`);
    uid[key] = created.user.id;
  }
  const keys = Object.keys(STAFF) as Array<keyof typeof STAFF>;
  // seen-open-verticals-task.md, phase 0: an owner for each vertical's test shop.
  const ownerUid: Record<string, string> = {};
  for (const shop of VERTICAL_SHOPS) {
    const { data: created, error } = await sb.auth.admin.createUser({ email: shop.ownerEmail, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name: 'المالك' } });
    if (error || !created.user) throw new Error(`user ${shop.ownerEmail}: ${JSON.stringify(error)}`);
    ownerUid[shop.ownerEmail] = created.user.id;
  }
  // seen-remove-pos-mens-tailoring-task.md, phase 6: the second men's shop, for the path without the selling screen.
  const noPosUid: Record<string, string> = {};
  for (const person of NOPOS_PEOPLE) {
    const { data: created, error } = await sb.auth.admin.createUser({ email: person.email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name: person.name } });
    if (error || !created.user) throw new Error(`user ${person.email}: ${JSON.stringify(error)}`);
    noPosUid[person.email] = created.user.id;
  }

  // seen-showcase-shop-task.md, phase 5: «سين للخياطة», the shop shown to customers, for 44-showcase.
  const showcaseUid: Record<string, string> = {};
  for (const person of SHOWCASE.people) {
    const { data: created, error } = await sb.auth.admin.createUser({ email: person.email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name: person.name } });
    if (error || !created.user) throw new Error(`user ${person.email}: ${JSON.stringify(error)}`);
    showcaseUid[person.email] = created.user.id;
  }

  // seen-superadmin-audit-2026-12-10-task.md, phase 5: the platform's admin, for 29-superadmin.
  const { data: admin, error: adminError } = await sb.auth.admin.createUser({ email: SUPER_ADMIN.email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name: SUPER_ADMIN.name } });
  if (adminError || !admin.user) throw new Error(`user ${SUPER_ADMIN.email}: ${JSON.stringify(adminError)}`);

  // One transaction.
  runSql(`
DO $seed$
BEGIN
PERFORM set_config('session_replication_role', 'replica', true);
DELETE FROM public.tenants WHERE id = ${q(SHOP.tenantId)};
INSERT INTO public.users (id, email, display_name, terms_version, privacy_version, legal_accepted_at) VALUES
  ${keys.map((k) => `(${q(uid[k])}, ${q(STAFF[k].email)}, ${q(STAFF[k].name)}, ${q(TERMS_VERSION)}, ${q(PRIVACY_VERSION)}, now())`).join(',\n  ')}
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name,
  terms_version = EXCLUDED.terms_version, privacy_version = EXCLUDED.privacy_version, legal_accepted_at = EXCLUDED.legal_accepted_at;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, subscription_status, is_test, vat_number, is_tax_enabled, default_tax_rate)
VALUES (${q(SHOP.tenantId)}, ${q(SHOP.name)}, ${q(STAFF.owner.email)}, ${q(uid.owner)}, '0500000000', 'active', 'active', true, ${q(SHOP.vatNumber)}, true, 15);
INSERT INTO public.branches (id, tenant_id, name, location, is_main)
VALUES (${q(SHOP.branchId)}, ${q(SHOP.tenantId)}, 'الفرع الرئيسي', 'الرياض', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id, must_change_pin) VALUES
  ${keys.map((k) => `(${q(STAFF[k].staffId)}, ${q(SHOP.tenantId)}, ${q(uid[k])}, ${q(STAFF[k].name)}, ${q(STAFF[k].email)}, ${q(STAFF[k].role)}, 'active', ${q(SHOP.branchId)}, false)`).join(',\n  ')};
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES (${q(CUSTOMER.id)}, ${q(SHOP.tenantId)}, ${q(CUSTOMER.name)}, ${q(CUSTOMER.phone)});
INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit, min_threshold) VALUES
  (${q(FABRIC.id)}, ${q(SHOP.tenantId)}, ${q(FABRIC.name)}, 'GOLDEN-COTTON', 'fabric', 'cotton', 'meter', 'meter', 1, 20, 0),
  (${q(PRODUCT.id)}, ${q(SHOP.tenantId)}, ${q(PRODUCT.name)}, 'GOLDEN-SHEMAGH', 'accessories', NULL, 'piece', 'piece', 1, ${PRODUCT.price}, 0);
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  (${q(SHOP.tenantId)}, ${q(SHOP.branchId)}, ${q(FABRIC.id)}, ${FABRIC.stock}),
  (${q(SHOP.tenantId)}, ${q(SHOP.branchId)}, ${q(PRODUCT.id)}, ${PRODUCT.stock});
${verticalShopsSql(ownerUid)}
${noPosShopSql(noPosUid)}
${showcaseShopSql(showcaseUid)}
INSERT INTO public.users (id, email, display_name, terms_version, privacy_version, legal_accepted_at)
VALUES (${q(admin.user.id)}, ${q(SUPER_ADMIN.email)}, ${q(SUPER_ADMIN.name)}, ${q(TERMS_VERSION)}, ${q(PRIVACY_VERSION)}, now())
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name;
INSERT INTO public.saas_users (uid, name, email, role, is_active) VALUES (${q(admin.user.id)}, ${q(SUPER_ADMIN.name)}, ${q(SUPER_ADMIN.email)}, 'super_admin', true)
ON CONFLICT (uid) DO UPDATE SET role = 'super_admin', is_active = true;
-- seen-first-time-celebrations-task.md: the seeded shops are shops of long standing -- their «مبروك» were seen
-- (as the migration does for today's shops), so no card covers the pages the other paths press on.
-- 39-celebrations signs up a shop of its own.
INSERT INTO public.tenant_milestones (tenant_id, key)
SELECT t.id, k.key FROM public.tenants t
 CROSS JOIN unnest(ARRAY['first_customer', 'first_fabric', 'first_order', 'first_payment', 'first_delivery',
                         'first_employee', 'first_sale', 'setup_done', 'orders_10', 'orders_100']) AS k(key)
 WHERE t.id IN (${[SHOP.tenantId, NOPOS.tenantId, ...VERTICAL_SHOPS.map((v) => v.tenantId)].map(q).join(', ')})
ON CONFLICT DO NOTHING;
END
$seed$;
`);

  // The showcase shop filled by the script's own SQL, as `--profile showcase` does (its own transaction).
  runSql(showcaseFillSql());

  // The seed is checked, not assumed.
  const { data: staff, error } = await sb.from('staff').select('id').eq('tenant_id', SHOP.tenantId);
  if (error || staff?.length !== keys.length) throw new Error(`seed did not take: ${JSON.stringify(error ?? staff)}`);
  const { data: vshops } = await sb.from('tenants').select('id').in('id', VERTICAL_SHOPS.map((v) => v.tenantId));
  if (vshops?.length !== VERTICAL_SHOPS.length) throw new Error(`vertical shops did not take: ${vshops?.length}`);
  console.log(`seeded ${VERTICAL_SHOPS.length} vertical test shops`);
  const { data: noPosStaff } = await sb.from('staff').select('id').eq('tenant_id', NOPOS.tenantId);
  if (noPosStaff?.length !== NOPOS_PEOPLE.length) throw new Error(`the second men's shop did not take: ${noPosStaff?.length}`);
  console.log(`seeded ${NOPOS.name}: ${NOPOS_PEOPLE.length} staff`);
  const { count: showcaseOrders } = await sb.from('orders').select('id', { count: 'exact', head: true }).eq('tenant_id', SHOWCASE.tenantId);
  if (showcaseOrders !== 133) throw new Error(`the showcase shop did not take: ${showcaseOrders} orders`);
  console.log(`seeded ${SHOWCASE.name}: 133 orders`);
  const { data: saas } = await sb.from('saas_users').select('uid').eq('email', SUPER_ADMIN.email);
  if (saas?.length !== 1) throw new Error(`the platform admin did not take: ${saas?.length}`);
  console.log(`seeded ${SHOP.name}: ${keys.length} staff, 1 customer, ${FABRIC.stock} m of ${FABRIC.name}, ${PRODUCT.stock} × ${PRODUCT.name}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
