-- seen-ready-made-vertical-task.md, phase 1: «ملابس جاهزة» (ready_made) -- a shop that sells ready-made
-- thobes, abayas, dresses and men's accessories from the POS, with no orders, measurements or stages of work.
--   1. the vertical (ready since 20270317000002, after golden 46), its capabilities, third at sign-up;
--   2. its stock categories, each counted by the piece and tied to a right inventory_category value;
--   3. its stages, as a fabric store's, without cutting;
--   4. its starting modules, without orders; the other activities' unchanged;
--   5. its starter kit at zero stock, with «تقصير» and «تضييق» as services.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/ready_made_vertical_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(17);

-- 1. The vertical.
SELECT is((SELECT readiness FROM public.verticals WHERE key = 'ready_made'), 'ready', 'ready_made is open for sign-up (golden 46 green)');
SELECT is((SELECT name_ar || ' / ' || name_en || ' / ' || name_ur FROM public.verticals WHERE key = 'ready_made' AND is_active),
  'ملابس جاهزة / Ready-made Clothing / ریڈی میڈ کپڑے', 'its name in Arabic, English and Urdu');
SELECT is((SELECT capabilities FROM public.verticals WHERE key = 'ready_made'),
  '{"body_measurements": null, "fabric_consumption": false, "sells_by_length": false, "order_dimensions": false, "orders_module": false, "workshop_term": "technician", "item_term": "piece"}'::jsonb,
  'no body measurements, fabric, lengths, dimensions or orders');
SELECT is((SELECT array_agg(key ORDER BY sort, key) FROM public.verticals WHERE key <> 'furniture' AND is_active),
  ARRAY['mens_tailoring', 'womens_tailoring', 'ready_made', 'fabric_store', 'specialty_clothing'],
  'at sign-up: men''s tailoring, women''s tailoring, ready-made, then the rest');

-- 2. Its categories.
SELECT is((SELECT array_agg(label_ar ORDER BY sort) FROM public.vertical_inventory_categories WHERE vertical_key = 'ready_made'),
  ARRAY['ثياب جاهزة', 'عبايات', 'فساتين', 'شماغ وغتر', 'عقال', 'ملابس داخلية', 'أحذية', 'إكسسوارات', 'أخرى'], 'its nine categories, in order');
SELECT is((SELECT count(*) FROM public.vertical_inventory_categories
            WHERE vertical_key = 'ready_made' AND (measure_kind <> 'count' OR coalesce(label_en, '') = '' OR coalesce(label_ur, '') = '')),
  0::bigint, 'each counted by the piece, in three languages');
SELECT is((SELECT array_agg(public.app_legacy_inventory_category(category_key, false)::text ORDER BY sort) FROM public.vertical_inventory_categories WHERE vertical_key = 'ready_made'),
  ARRAY['ready_made', 'ready_made', 'ready_made', 'ready_made', 'accessories', 'ready_made', 'ready_made', 'accessories', 'other'],
  'each tied to a right inventory_category value');
SELECT is(ARRAY[public.app_legacy_inventory_category('fabric', false)::text, public.app_legacy_inventory_category('linen', true)::text,
                public.app_legacy_inventory_category('foam', false)::text],
  ARRAY['fabric', 'fabric', 'other'], 'the other activities'' categories map as before');

-- 3. Its stages.
SELECT is((SELECT array_agg(stage_key || ':' || phase ORDER BY sort) FROM public.vertical_workflow_stages WHERE vertical_key = 'ready_made'),
  ARRAY['order_received:received', 'ready_pickup:ready', 'delivered:delivered', 'cancelled:cancelled'], 'its stages: no cutting, no sewing');
SELECT is((SELECT count(*) FROM public.vertical_workflow_stages
            WHERE vertical_key = 'ready_made' AND (consumes_materials OR legacy_status IS NULL OR label_en IS NULL OR label_ur IS NULL)),
  0::bigint, 'none takes material, each writes a status and has its words');

-- 4. Its modules.
SELECT is(public.app_starting_modules('ready_made'), '["pos","inventory","invoicing","customers"]'::jsonb, 'it starts with the POS, stock, invoices and customers -- no orders');
SELECT is(ARRAY[public.app_starting_modules('mens_tailoring'), public.app_starting_modules('womens_tailoring'), public.app_starting_modules('fabric_store')],
  ARRAY['["orders","inventory","invoicing","customers"]'::jsonb, '["pos","orders","inventory","invoicing","customers"]'::jsonb, '["pos","orders","inventory","invoicing","customers"]'::jsonb],
  'the other activities start as before');

-- 5. Its starter kit.
SELECT is((SELECT array_agg(name ORDER BY sort) FROM public.vertical_starter_items WHERE vertical_key = 'ready_made'),
  ARRAY['ثوب جاهز', 'عباية', 'فستان', 'شماغ', 'غترة', 'عقال', 'تقصير', 'تضييق'], 'its kit: six pieces and two services');

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a0310000-0000-4000-8000-000000000001', 'Abaya Shop', 'rm-abaya@example.invalid', '0500031001', 'active', true, 'ready_made');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0310000-0000-4000-8000-000000000001', 'a0310000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0310000-0000-4000-8000-000000000001', 'a0310000-0000-4000-8000-000000000001', 'd0310000-0000-4000-8000-000000000001', 'Owner', 'rm-own@example.invalid', 'owner', NULL, 'active', 'b0310000-0000-4000-8000-000000000001');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0310000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$ SELECT public.apply_vertical_starter() $$, 'the owner adds the kit');
RESET ROLE;
SELECT is((SELECT array_agg(name || ':' || category::text || ':' || category_key || ':' || unit::text ORDER BY name) FROM public.inventory_items
            WHERE tenant_id = 'a0310000-0000-4000-8000-000000000001' AND name IN ('عباية', 'عقال', 'شماغ')),
  ARRAY['شماغ:ready_made:shemagh:piece', 'عباية:ready_made:abayas:piece', 'عقال:accessories:iqal:piece'],
  'each piece in its category and tied to its inventory_category, by the piece');
SELECT is((SELECT count(*) FROM public.inventory_items WHERE tenant_id = 'a0310000-0000-4000-8000-000000000001' AND is_service AND barcode IS NULL AND name IN ('تقصير', 'تضييق')),
  2::bigint, '«تقصير» and «تضييق» are services, with no barcode');
SELECT is((SELECT coalesce(sum(bi.quantity), 0) FROM public.branch_inventory bi JOIN public.inventory_items i ON i.id = bi.item_id
            WHERE i.tenant_id = 'a0310000-0000-4000-8000-000000000001'), 0::numeric, 'at zero stock');

SELECT * FROM finish();
ROLLBACK;
