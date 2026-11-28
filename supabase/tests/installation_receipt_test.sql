-- seen-open-verticals-task.md, wave 2 (item 7): furniture's optional
-- «تركيب» stage, between ready and delivered; and the delivery receipt the
-- customer signs on the device (the signature saved as one of the order's
-- photos' kind of file, its path on the order).
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/installation_receipt_test.sql
BEGIN;
SELECT plan(6);

SELECT is((SELECT string_agg(stage_key, ',' ORDER BY sort) FROM public.vertical_workflow_stages
            WHERE vertical_key = 'furniture' AND stage_key IN ('ready', 'installation', 'delivered')),
  'ready,installation,delivered', '«تركيب» comes between ready and delivered');
SELECT is((SELECT phase || '/' || legacy_status::text FROM public.vertical_workflow_stages WHERE vertical_key = 'furniture' AND stage_key = 'installation'),
  'ready/ready', 'and counts as ready, not delivered');

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a9900000-0000-4000-8000-000000000001', 'Install Shop', 'ins-shop@example.invalid', '0500009901', 'active', true, 'furniture');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b9900000-0000-4000-8000-000000000001', 'a9900000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c9900000-0000-4000-8000-000000000001', 'a9900000-0000-4000-8000-000000000001', 'd9900000-0000-4000-8000-000000000001', 'Owner', 'ins-own@example.invalid', 'owner', NULL, 'active', 'b9900000-0000-4000-8000-000000000001');
INSERT INTO public.orders (id, tenant_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id) VALUES
  ('99900000-0000-4000-8000-000000000001', 'a9900000-0000-4000-8000-000000000001', 'عميل', 1, now() + interval '2 days', 900, 900, 'ready', 'installation', 'tailoring', 'b9900000-0000-4000-8000-000000000001');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d9900000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.record_delivery_receipt('99900000-0000-4000-8000-000000000001',
    'a9900000-0000-4000-8000-000000000001/99900000-0000-4000-8000-000000000001/sig.jpg', 'محمد العميل')
$$, 'the customer signs the delivery receipt');
SELECT throws_ok($$
  SELECT public.record_delivery_receipt('99900000-0000-4000-8000-000000000001', 'other/place/sig.jpg', 'محمد')
$$, '22023', NULL, 'a signature from this order only');
SELECT throws_ok($$
  SELECT public.record_delivery_receipt('99900000-0000-4000-8000-000000000001',
    'a9900000-0000-4000-8000-000000000001/99900000-0000-4000-8000-000000000001/sig.jpg', ' ')
$$, '22023', NULL, 'and the signer''s name');
RESET ROLE;
SELECT is((SELECT delivery_signed_by || '|' || (delivery_signed_at IS NOT NULL)::text FROM public.orders WHERE id = '99900000-0000-4000-8000-000000000001'),
  'محمد العميل|true', 'saved with who signed and when');
SELECT * FROM finish();
ROLLBACK;
