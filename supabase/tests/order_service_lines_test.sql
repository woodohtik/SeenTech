-- seen-open-verticals-task.md, wave 1 (shared item 5): a service -- an
-- alteration, the urgent fee -- on a tailoring order. It is priced and taxed
-- like the order's other lines, and saved like the POS's product lines
-- (ready_made, its item, no stage), so the workshop never sees it.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/order_service_lines_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(8);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a5000000-0000-4000-8000-000000000001', 'Svc Order Shop', 'svo-shop@example.invalid', '0500000501', 'active', true, 'womens_tailoring'),
  ('a5000000-0000-4000-8000-000000000002', 'Other Shop', 'svo-other@example.invalid', '0500000502', 'active', true, 'womens_tailoring');
-- seen-simplified-invoice-no-trn-task.md: a shop's VAT is now on by default; this test's
-- sums are without tax, as they were written, so its shops say tax off.
UPDATE public.tenants SET is_tax_enabled = false WHERE id IN ('a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('b5000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000002', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000001', 'Owner', 'svo-own@example.invalid', 'owner', NULL, 'active', 'b5000000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'عميلة', '0500000503');
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, is_service) VALUES
  ('f5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'رسوم استعجال', 'other', 'other', 'piece', 'piece', 1, 'URG-1', 50, true),
  ('f5000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000001', 'قماش', 'fabric', 'fabric', 'meter', 'meter', 1, 'FAB-1', 20, false),
  ('f5000000-0000-4000-8000-000000000003', 'a5000000-0000-4000-8000-000000000002', 'خدمة محل ثاني', 'other', 'other', 'piece', 'piece', 1, 'OTH-1', 10, true);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d5000000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.create_tailoring_order('95500000-0000-4000-8000-000000000001'::uuid,
    '{"customer_id":"e5000000-0000-4000-8000-000000000001","is_urgent":true}'::jsonb,
    '[{"garment_type":"عباية","quantity":1,"price":400},{"service_id":"f5000000-0000-4000-8000-000000000001","quantity":1,"price":50}]'::jsonb)
$$, 'an abaya and the urgent fee on one order');
RESET ROLE;

SELECT is((SELECT total_amount FROM public.orders WHERE id = '95500000-0000-4000-8000-000000000001'), 450::numeric,
  'the fee is in the order''s total');
SELECT is((SELECT type::text || '|' || name || '|' || COALESCE(status::text, '-') FROM public.order_items
            WHERE order_id = '95500000-0000-4000-8000-000000000001' AND item_id = 'f5000000-0000-4000-8000-000000000001'),
  'ready_made|رسوم استعجال|-', 'saved as a product line with the service''s name and no workshop stage');
SELECT is((SELECT count(*) FROM public.order_items WHERE order_id = '95500000-0000-4000-8000-000000000001' AND type = 'custom'), 1::bigint,
  'the abaya stays the one garment');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d5000000-0000-4000-8000-000000000001"}';
SELECT throws_ok($$
  SELECT public.create_tailoring_order(gen_random_uuid(), '{"customer_id":"e5000000-0000-4000-8000-000000000001"}'::jsonb,
    '[{"service_id":"f5000000-0000-4000-8000-000000000003","quantity":1,"price":10}]'::jsonb)
$$, '42501', NULL, 'never another shop''s service');
SELECT throws_ok($$
  SELECT public.create_tailoring_order(gen_random_uuid(), '{"customer_id":"e5000000-0000-4000-8000-000000000001"}'::jsonb,
    '[{"service_id":"f5000000-0000-4000-8000-000000000002","quantity":1,"price":10}]'::jsonb)
$$, '42501', NULL, 'a product with stock is not a service line');
SELECT lives_ok($$
  SELECT public.update_tailoring_order('95600000-0000-4000-8000-000000000001'::uuid, '95500000-0000-4000-8000-000000000001'::uuid,
    '{"is_urgent":true}'::jsonb,
    '[{"garment_type":"عباية","quantity":1,"price":400},{"service_id":"f5000000-0000-4000-8000-000000000001","quantity":1,"price":60}]'::jsonb, 'الرسوم')
$$, 'editing the order keeps the service line');
RESET ROLE;
SELECT is((SELECT type::text || '|' || price FROM public.order_items
            WHERE order_id = '95500000-0000-4000-8000-000000000001' AND item_id = 'f5000000-0000-4000-8000-000000000001'),
  'ready_made|60.00', 'still a product line, at its new price');

SELECT * FROM finish();
ROLLBACK;
