-- seen-measurements-default-view-fields-style-on-order-task.md, phase 3 (question 3):
-- 20270203000000_hide_advanced_measurements.sql turns the ready-made advanced
-- measurements off in a shop that has its own rows; its library and own
-- measurements stay as it set them, and no customer value changes.
-- The migration is replayed here on test rows (it is idempotent: what it
-- already turned off is in the backup, and a row already hidden is left).
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/hide_advanced_measurements_test.sql
BEGIN;
SELECT plan(7);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a7100000-0000-4000-8000-000000000001', 'Advanced Shop', 'adv@example.invalid', '0500017001', 'active', true, 'mens_tailoring');
INSERT INTO public.tenant_measurement_fields (id, tenant_id, set_key, field_key, kind, sort, tier, hidden, label_ar) VALUES
  ('f7100000-0000-4000-8000-000000000001', 'a7100000-0000-4000-8000-000000000001', 'thobe', 'waist', 'builtin', 14, 'advanced', false, NULL),
  ('f7100000-0000-4000-8000-000000000002', 'a7100000-0000-4000-8000-000000000001', 'thobe', 'length', 'builtin', 1, 'basic', false, NULL),
  ('f7100000-0000-4000-8000-000000000003', 'a7100000-0000-4000-8000-000000000001', 'thobe', 'armhole', 'library', 17, 'advanced', false, NULL),
  ('f7100000-0000-4000-8000-000000000004', 'a7100000-0000-4000-8000-000000000001', 'thobe', 'c_tk1abc', 'custom', 18, 'advanced', false, 'طول التكة');
INSERT INTO public.customers (id, tenant_id, name, phone, measurements) VALUES
  ('c7100000-0000-4000-8000-000000000001', 'a7100000-0000-4000-8000-000000000001', 'عميل', '0500017002', '{"waist": 82, "length": 150}');
SET session_replication_role = DEFAULT;

-- The migration's statement, verbatim (the runner sends SQL, no psql include).
WITH ready_made_advanced(set_key, field_key) AS (
  VALUES
    ('thobe', 'sleeveCuff'), ('thobe', 'sleeveTopWidth'), ('thobe', 'sleeveHem'), ('thobe', 'cuffWidth'),
    ('thobe', 'waist'), ('thobe', 'bottomHem'), ('thobe', 'neckFold'),
    ('womens', 'underBust'), ('womens', 'backLength'), ('womens', 'backWidth'), ('womens', 'bustPointLength'),
    ('womens', 'sideLength'), ('womens', 'frontWaistLength')
), turned_off AS (
  SELECT f.id, f.hidden
    FROM public.tenant_measurement_fields f
    JOIN ready_made_advanced a ON a.set_key = f.set_key AND a.field_key = f.field_key
   WHERE f.kind = 'builtin' AND NOT f.hidden
), saved AS (
  INSERT INTO public.tenant_measurement_fields_hidden_backup (field_id, hidden)
  SELECT id, hidden FROM turned_off
  ON CONFLICT (field_id) DO NOTHING
  RETURNING field_id
)
UPDATE public.tenant_measurement_fields f
   SET hidden = true, updated_at = now()
  FROM saved
 WHERE f.id = saved.field_id;

SELECT is((SELECT hidden FROM public.tenant_measurement_fields WHERE id = 'f7100000-0000-4000-8000-000000000001'), true,
  'a ready-made advanced measurement the shop had on is now off');
SELECT is((SELECT hidden FROM public.tenant_measurement_fields WHERE id = 'f7100000-0000-4000-8000-000000000002'), false,
  'a basic one stays on');
SELECT is((SELECT hidden FROM public.tenant_measurement_fields WHERE id = 'f7100000-0000-4000-8000-000000000003'), false,
  'a library one the shop turned on stays on, even marked advanced');
SELECT is((SELECT hidden FROM public.tenant_measurement_fields WHERE id = 'f7100000-0000-4000-8000-000000000004'), false,
  'the shop''s own stays on, even marked advanced');
SELECT is((SELECT (measurements->>'waist')::numeric FROM public.customers WHERE id = 'c7100000-0000-4000-8000-000000000001'), 82::numeric,
  'the customer''s waist is untouched');
SELECT is((SELECT hidden FROM public.tenant_measurement_fields_hidden_backup WHERE field_id = 'f7100000-0000-4000-8000-000000000001'), false,
  'its old setting is kept for the rollback');
SELECT ok(NOT has_table_privilege('authenticated', 'public.tenant_measurement_fields_hidden_backup', 'select'),
  'the backup is not open to the app');

SELECT * FROM finish();
ROLLBACK;
