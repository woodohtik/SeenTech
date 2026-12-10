-- seen-role-readings-gaps-task.md, phase 2 (Q4): the tailor's defaults have
-- no «العملاء» page (customers.view off); they still read the customer's name
-- and measurements inside their own order (customers.view_measurements on).
-- A shop that saved its own tailor role keeps what it says.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/tailor_no_customers_page_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(5);

SELECT is((SELECT allowed FROM public.role_default_permissions WHERE role_key = 'tailor' AND permission_key = 'customers.view'), false,
  'the tailor''s default: no customers page');
SELECT is((SELECT allowed FROM public.role_default_permissions WHERE role_key = 'tailor' AND permission_key = 'customers.view_measurements'), true,
  'the measurements in their orders stay');
SELECT is((SELECT allowed FROM public.role_default_permissions WHERE role_key = 'tailor' AND permission_key = 'orders.view'), true,
  'and the orders page (their own orders)');

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a8200000-0000-4000-8000-0000000000a1', 'Tailor Own Role', 'tr-own@example.invalid', '0500000f21', 'active', true, 'mens_tailoring');
INSERT INTO public.roles (id, tenant_id, role_key, name, permissions) VALUES
  ('f8200000-0000-4000-8000-0000000000a1', 'a8200000-0000-4000-8000-0000000000a1', 'tailor', 'خياط', '{"customers.view": true}'::jsonb);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('c8200000-0000-4000-8000-0000000000a1', 'a8200000-0000-4000-8000-0000000000a1', NULL, 'Own', NULL, 'tailor', 'active'),
  ('c8200000-0000-4000-8000-0000000000a2', 'a8200000-0000-4000-8000-0000000000a1', NULL, 'Own 2', NULL, 'tailor', 'active');
SET session_replication_role = DEFAULT;

SELECT is(public.app_effective_permissions('c8200000-0000-4000-8000-0000000000a1') -> 'customers.view', 'true'::jsonb,
  'a shop that saved its tailor role with the page keeps it');
DELETE FROM public.roles WHERE id = 'f8200000-0000-4000-8000-0000000000a1';
SELECT is(public.app_effective_permissions('c8200000-0000-4000-8000-0000000000a2') -> 'customers.view', 'false'::jsonb,
  'a shop on the defaults takes the new one');

SELECT * FROM finish();
ROLLBACK;
