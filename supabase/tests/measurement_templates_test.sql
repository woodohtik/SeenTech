-- seen-measurement-templates-task.md, phase 1: the shop's measurement
-- template (its order, its library and own measurements, required, hidden,
-- shown to the customer) and its views; the customer's link keeps the values
-- it does not show.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/measurement_templates_test.sql
BEGIN;
SELECT plan(12);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ac100000-0000-4000-8000-000000000001', 'Template Shop', 'mt-shop@example.invalid', '0500012001', 'active', true, 'mens_tailoring'),
  ('ac100000-0000-4000-8000-000000000002', 'Other Shop', 'mt-other@example.invalid', '0500012002', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bc100000-0000-4000-8000-000000000001', 'ac100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cc100000-0000-4000-8000-000000000001', 'ac100000-0000-4000-8000-000000000001', 'dc100000-0000-4000-8000-000000000001', 'Owner', 'mt-own@example.invalid', 'owner', NULL, 'active', 'bc100000-0000-4000-8000-000000000001'),
  ('cc100000-0000-4000-8000-000000000002', 'ac100000-0000-4000-8000-000000000001', 'dc100000-0000-4000-8000-000000000002', 'Tailor', 'mt-tailor@example.invalid', 'tailor', NULL, 'active', 'bc100000-0000-4000-8000-000000000001');
INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, label_ar, sort) VALUES
  ('ac100000-0000-4000-8000-000000000002', 'thobe', 'c_other1', 'custom', 'مقاس محل آخر', 20);
INSERT INTO public.customers (id, tenant_id, name, phone, measurements, measurements_token, measurements_token_expires_at) VALUES
  ('ec100000-0000-4000-8000-000000000001', 'ac100000-0000-4000-8000-000000000001', 'عميل', '0500012099',
   '{"length": 140, "custom": {"c_staff1": 12.5, "c_visib1": 30}, "fieldNotes": {"c_staff1": "للخياط"}}',
   public.measurements_token_digest('0e000000-0000-4000-8000-0000000000c9'), now() + interval '2 days');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dc100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, sort, tier, column_side)
  VALUES ('ac100000-0000-4000-8000-000000000001', 'thobe', 'armhole', 'library', 17, 'basic', 'end')
$$, 'the owner adds a measurement from the library');
SELECT lives_ok($$
  INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, label_ar, label_en, sort)
  VALUES ('ac100000-0000-4000-8000-000000000001', 'thobe', 'c_tk1abc', 'custom', 'طول التكة', 'Tikka length', 18)
$$, 'and one of the shop''s own, by its name');
SELECT is((SELECT count(*) FROM public.tenant_measurement_fields), 2::bigint, 'the shop reads its own fields only');
SELECT throws_ok($$
  INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, sort)
  VALUES ('ac100000-0000-4000-8000-000000000001', 'thobe', 'c_noname', 'custom', 19)
$$, '23514', NULL, 'a shop''s own measurement needs its Arabic name');
SELECT throws_ok($$
  INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, label_ar, sort)
  VALUES ('ac100000-0000-4000-8000-000000000001', 'thobe', 'chest x', 'custom', 'خطأ', 19)
$$, '23514', NULL, 'and a key of letters and digits');
SELECT lives_ok($$
  INSERT INTO public.tenant_measurement_settings (tenant_id, default_view, enabled_views)
  VALUES ('ac100000-0000-4000-8000-000000000001', 'data', ARRAY['data', 'data_drawing'])
$$, 'the owner picks the default view and hides one');
SELECT throws_ok($$
  UPDATE public.tenant_measurement_settings SET default_view = 'figure' WHERE tenant_id = 'ac100000-0000-4000-8000-000000000001'
$$, '23514', NULL, 'the default view is one of the shown ones');

SET LOCAL request.jwt.claims = '{"sub":"dc100000-0000-4000-8000-000000000002"}';
SELECT throws_ok($$
  INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, sort)
  VALUES ('ac100000-0000-4000-8000-000000000001', 'thobe', 'backLength', 'library', 19)
$$, '42501', NULL, 'a tailor (no settings permission) changes nothing');
RESET ROLE;

-- The limit: twenty of the shop's own measurements.
SET session_replication_role = replica;
INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, label_ar, sort)
SELECT 'ac100000-0000-4000-8000-000000000001', 'thobe', 'c_lim' || lpad(g::text, 3, '0'), 'custom', 'مقاس ' || g, 100 + g FROM generate_series(1, 19) g;
SET session_replication_role = DEFAULT;
SELECT throws_ok($$
  INSERT INTO public.tenant_measurement_fields (tenant_id, set_key, field_key, kind, label_ar, sort)
  VALUES ('ac100000-0000-4000-8000-000000000001', 'thobe', 'c_over21', 'custom', 'زائد', 200)
$$, 'P0001', NULL, 'the 21st own measurement is refused');

-- seen-order-inline-customer-task.md, item 4: a shop's first saved settings open on «رسومي» unless it picks another.
SET session_replication_role = replica;
INSERT INTO public.tenant_measurement_settings (tenant_id) VALUES ('ac100000-0000-4000-8000-000000000002');
SET session_replication_role = DEFAULT;
SELECT is((SELECT default_view FROM public.tenant_measurement_settings WHERE tenant_id = 'ac100000-0000-4000-8000-000000000002'),
  'figure', 'the default view is «رسومي» when a shop saves none');

-- The customer's link sends only what it shows; the rest stays.
SELECT ok(public.save_public_measurements('0e000000-0000-4000-8000-0000000000c9',
  '{"length": 150, "custom": {"c_visib1": 31}}'::jsonb) IS NOT NULL, 'the customer saves from the link');
SELECT is((SELECT measurements FROM public.customers WHERE id = 'ec100000-0000-4000-8000-000000000001'),
  '{"length": 150, "custom": {"c_staff1": 12.5, "c_visib1": 31}, "fieldNotes": {"c_staff1": "للخياط"}}'::jsonb,
  'its value is saved; the measurement it does not see, and the tailor''s notes, stay');

SELECT * FROM finish();
ROLLBACK;
