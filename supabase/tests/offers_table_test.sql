-- seen-promotional-offers-task.md, phase 3: the offers table -- its checks
-- (founder question 13), who reads and changes it, the offers in force on a
-- day and in a branch, and the new order columns default to nothing.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/offers_table_test.sql
BEGIN;
SELECT plan(15);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ad200000-0000-4000-8000-000000000001', 'Offers Shop', 'of-shop@example.invalid', '0500014001', 'active', true, 'mens_tailoring'),
  ('ad200000-0000-4000-8000-000000000002', 'Other Shop', 'of-other@example.invalid', '0500014002', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bd200000-0000-4000-8000-000000000001', 'ad200000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('bd200000-0000-4000-8000-000000000002', 'ad200000-0000-4000-8000-000000000001', 'Second', 'y', false),
  ('bd200000-0000-4000-8000-000000000003', 'ad200000-0000-4000-8000-000000000002', 'Theirs', 'z', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cd200000-0000-4000-8000-000000000001', 'ad200000-0000-4000-8000-000000000001', 'dd200000-0000-4000-8000-000000000001', 'Owner', 'of-own@example.invalid', 'owner', NULL, 'active', 'bd200000-0000-4000-8000-000000000001'),
  ('cd200000-0000-4000-8000-000000000002', 'ad200000-0000-4000-8000-000000000001', 'dd200000-0000-4000-8000-000000000002', 'Tailor', 'of-tailor@example.invalid', 'tailor', NULL, 'active', 'bd200000-0000-4000-8000-000000000001'),
  ('cd200000-0000-4000-8000-000000000003', 'ad200000-0000-4000-8000-000000000002', 'dd200000-0000-4000-8000-000000000003', 'Other', 'of-oth@example.invalid', 'owner', NULL, 'active', 'bd200000-0000-4000-8000-000000000003');
INSERT INTO public.offers (tenant_id, name_ar, kind, rule, starts_on) VALUES
  ('ad200000-0000-4000-8000-000000000002', 'عرض محل آخر', 'scope_discount', '{"scope":{"kind":"all"},"mode":"percent","value":10}', '2026-01-01');
SET session_replication_role = DEFAULT;

SELECT is((SELECT count(*) FROM public.order_items WHERE offer_discount <> 0 OR offer_id IS NOT NULL), 0::bigint,
  'no stored order line carries an offer');
SELECT is((SELECT count(*) FROM public.orders WHERE offer_discount_amount <> 0 OR applied_offers IS NOT NULL), 0::bigint,
  'no stored order carries an offer');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd200000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  INSERT INTO public.offers (id, tenant_id, name_ar, kind, rule, starts_on, ends_on, sort) VALUES
    ('ed200000-0000-4000-8000-000000000001', 'ad200000-0000-4000-8000-000000000001', 'فصّل ثوبين والثالث مجاناً', 'buy_x_get_y',
     '{"scope":{"kind":"tailoring"},"buyQty":2,"getQty":1,"getPercent":100}', '2026-12-01', '2026-12-31', 1)
$$, 'the owner adds «the third free»');
SELECT lives_ok($$
  INSERT INTO public.offers (id, tenant_id, name_ar, kind, rule, starts_on, branch_ids, sort, license_no) VALUES
    ('ed200000-0000-4000-8000-000000000002', 'ad200000-0000-4000-8000-000000000001', 'تخفيضات الفرع الثاني', 'scope_discount',
     '{"scope":{"kind":"products"},"mode":"percent","value":15}', '2026-12-01', ARRAY['bd200000-0000-4000-8000-000000000002']::uuid[], 2, 'EID-1')
$$, 'and a sale in one branch, with its licence number');
SELECT is((SELECT count(*) FROM public.offers), 2::bigint, 'the shop reads its own offers only');

SELECT throws_ok($$
  INSERT INTO public.offers (tenant_id, name_ar, kind, rule, starts_on) VALUES
    ('ad200000-0000-4000-8000-000000000001', 'خصم 95', 'scope_discount', '{"scope":{"kind":"all"},"mode":"percent","value":95}', '2026-12-01')
$$, '23514', NULL, 'a percentage above 90 is refused (question 13)');
SELECT throws_ok($$
  INSERT INTO public.offers (tenant_id, name_ar, kind, rule, starts_on) VALUES
    ('ad200000-0000-4000-8000-000000000001', 'نص قطعة', 'buy_x_get_y', '{"scope":{"kind":"all"},"buyQty":1.5,"getQty":1,"getPercent":100}', '2026-12-01')
$$, '23514', NULL, 'X and Y are whole numbers');
SELECT throws_ok($$
  INSERT INTO public.offers (tenant_id, name_ar, kind, rule, starts_on) VALUES
    ('ad200000-0000-4000-8000-000000000001', 'باقة صفر', 'bundle_price', '{"scope":{"kind":"all"},"bundleQty":3,"bundlePrice":0}', '2026-12-01')
$$, '23514', NULL, 'a bundle price above zero');
SELECT throws_ok($$
  INSERT INTO public.offers (tenant_id, name_ar, kind, rule, starts_on, ends_on) VALUES
    ('ad200000-0000-4000-8000-000000000001', 'تواريخ', 'scope_discount', '{"scope":{"kind":"all"},"mode":"percent","value":10}', '2026-12-10', '2026-12-01')
$$, '23514', NULL, 'the end is not before the start');
SELECT throws_ok($$
  INSERT INTO public.offers (tenant_id, name_ar, kind, rule, starts_on, branch_ids) VALUES
    ('ad200000-0000-4000-8000-000000000001', 'فرع غيري', 'scope_discount', '{"scope":{"kind":"all"},"mode":"percent","value":10}', '2026-12-01',
     ARRAY['bd200000-0000-4000-8000-000000000003']::uuid[])
$$, '42501', NULL, 'not on another shop''s branch');

SELECT is(jsonb_array_length(public.app_active_offers('2026-12-15 10:00+03', 'bd200000-0000-4000-8000-000000000001')), 1,
  'in force in the main branch on 15 December: the first offer only');
SELECT is((SELECT array_agg(o->>'name' ORDER BY n) FROM jsonb_array_elements(public.app_active_offers('2026-12-15 10:00+03', 'bd200000-0000-4000-8000-000000000002')) WITH ORDINALITY t(o, n)),
  ARRAY['فصّل ثوبين والثالث مجاناً', 'تخفيضات الفرع الثاني'], 'in the second branch: both, in the shop''s order');
SELECT is(jsonb_array_length(public.app_active_offers('2027-01-01 00:30+03', 'bd200000-0000-4000-8000-000000000001')), 0,
  'the shop''s days are Saudi days: after midnight on 1 January the December offer has ended');
SELECT is(public.app_offers_apply(public.app_active_offers('2026-12-15 10:00+03', 'bd200000-0000-4000-8000-000000000001'),
  '[{"kind":"tailoring","price":150,"quantity":3}]')->'total', '150'::jsonb, 'and the engine applies it: 3 x 150, one free');

SET LOCAL request.jwt.claims = '{"sub":"dd200000-0000-4000-8000-000000000002"}';
SELECT throws_ok($$
  INSERT INTO public.offers (tenant_id, name_ar, kind, rule, starts_on) VALUES
    ('ad200000-0000-4000-8000-000000000001', 'عرض الخياط', 'scope_discount', '{"scope":{"kind":"all"},"mode":"percent","value":10}', '2026-12-01')
$$, '42501', NULL, 'a tailor (no settings permission) adds no offer');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
