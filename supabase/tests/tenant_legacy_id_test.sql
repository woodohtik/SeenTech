-- seen-full-live-audit-2026-12-02-task.md, H1 (ح1): tenants_tax_settings_sync
-- wrote the settings document into tenants.legacy_id, which is UNIQUE. Every
-- shop that turned VAT on from the setup screen got the very same text
-- ({"enabled": true, "vatRate": 15}); the second one failed with
-- tenants_legacy_id_key and could not finish its setup.
-- The document lives in tax_settings only; legacy_id is the old id, nothing else.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/tenant_legacy_id_test.sql
BEGIN;
SELECT plan(17);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, is_tax_enabled, default_tax_rate) VALUES
  ('af100000-0000-4000-8000-000000000001', 'Vat Shop One',   'lg-one@example.invalid',   '0500015001', 'pending', true, 'mens_tailoring', false, 15),
  ('af100000-0000-4000-8000-000000000002', 'Vat Shop Two',   'lg-two@example.invalid',   '0500015002', 'pending', true, 'mens_tailoring', false, 15),
  ('af100000-0000-4000-8000-000000000003', 'Vat Shop Three', 'lg-three@example.invalid', '0500015003', 'pending', true, 'mens_tailoring', false, 15);
SET session_replication_role = DEFAULT;

-- The setup screen's own update: the two columns, no tax_settings.
SELECT lives_ok($$
  UPDATE public.tenants SET status = 'active', is_tax_enabled = true, default_tax_rate = 15
   WHERE id = 'af100000-0000-4000-8000-000000000001'
$$, 'the first shop registers for VAT');
SELECT lives_ok($$
  UPDATE public.tenants SET status = 'active', is_tax_enabled = true, default_tax_rate = 15
   WHERE id = 'af100000-0000-4000-8000-000000000002'
$$, 'and so does the second, with the very same choice');
SELECT is((SELECT count(*) FROM public.tenants WHERE id::text LIKE 'af100000-%' AND legacy_id IS NOT NULL), 0::bigint,
  'nothing was written into legacy_id');
SELECT is((SELECT count(*) FROM public.tenants WHERE id::text LIKE 'af100000-%'
            AND (tax_settings->>'enabled')::boolean AND (tax_settings->>'vatRate')::numeric = 15), 2::bigint,
  'both shops have VAT on at 15 in tax_settings');

-- The settings page's update: the document itself, the same for two shops.
SELECT lives_ok($$
  UPDATE public.tenants SET tax_settings = '{"enabled": true, "vatRate": 15, "tailoringTaxType": "inclusive"}'::jsonb
   WHERE id IN ('af100000-0000-4000-8000-000000000001', 'af100000-0000-4000-8000-000000000002')
$$, 'two shops save the very same settings document');
SELECT is((SELECT count(*) FROM public.tenants WHERE id::text LIKE 'af100000-%' AND legacy_id IS NOT NULL), 0::bigint,
  'still nothing in legacy_id');

-- tax_settings still drives the two columns the point of sale reads.
UPDATE public.tenants SET tax_settings = '{"enabled": false, "vatRate": 5}'::jsonb WHERE id = 'af100000-0000-4000-8000-000000000001';
SELECT is((SELECT is_tax_enabled FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000001'), false, 'the document turns the column off');
SELECT is((SELECT default_tax_rate FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000001'), 5::numeric, 'and sets its rate');

-- An older app version still writes the document into legacy_id: it is read
-- into tax_settings and not kept there.
SELECT lives_ok($$
  UPDATE public.tenants SET legacy_id = '{"tax_settings": {"enabled": true, "vatRate": 15, "trn": "300000000000003"}}'
   WHERE id = 'af100000-0000-4000-8000-000000000003'
$$, 'an older app writes the document into legacy_id');
SELECT is((SELECT tax_settings->>'trn' FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000003'), '300000000000003',
  'tax_settings took it');
SELECT is((SELECT legacy_id FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000003'), NULL,
  'and legacy_id does not keep a document');
SELECT is((SELECT is_tax_enabled FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000003'), true, 'the column follows');

-- A real old id is an id: kept through a settings change, and setting or
-- clearing it does not touch the settings.
UPDATE public.tenants SET legacy_id = 'old-shop-4471' WHERE id = 'af100000-0000-4000-8000-000000000003';
SELECT is((SELECT tax_settings->>'trn' FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000003'), '300000000000003',
  'setting a real old id leaves the settings alone');
UPDATE public.tenants SET is_tax_enabled = false WHERE id = 'af100000-0000-4000-8000-000000000003';
SELECT is((SELECT legacy_id FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000003'), 'old-shop-4471',
  'a real old id survives a tax change');
UPDATE public.tenants SET legacy_id = NULL WHERE id = 'af100000-0000-4000-8000-000000000003';
SELECT is((SELECT tax_settings->>'trn' FROM public.tenants WHERE id = 'af100000-0000-4000-8000-000000000003'), '300000000000003',
  'clearing legacy_id does not wipe the settings');

-- The cleanup: no shop keeps a document in legacy_id beside its tax_settings.
SELECT is((SELECT count(*) FROM public.tenants WHERE legacy_id LIKE '{%' AND tax_settings IS NOT NULL), 0::bigint,
  'no settings document left in legacy_id');
SELECT ok(NOT has_table_privilege('authenticated', 'public.tenants_legacy_id_backup', 'select')
      AND NOT has_table_privilege('anon', 'public.tenants_legacy_id_backup', 'select'),
  'the backup of the old values is not open to the app');

SELECT * FROM finish();
ROLLBACK;
