-- seen-open-verticals-task.md, wave 2 (item 6): an order's photos marked
-- «قبل» or «بعد» (a sofa as it came in, and as it left), only the order's own
-- photos; and a piece's condition when it was received.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/order_image_tags_test.sql
BEGIN;
SELECT plan(5);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a8900000-0000-4000-8000-000000000001', 'Sofa Shop', 'tag-shop@example.invalid', '0500008901', 'active', true, 'furniture');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b8900000-0000-4000-8000-000000000001', 'a8900000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c8900000-0000-4000-8000-000000000001', 'a8900000-0000-4000-8000-000000000001', 'd8900000-0000-4000-8000-000000000001', 'Owner', 'tag-own@example.invalid', 'owner', NULL, 'active', 'b8900000-0000-4000-8000-000000000001');
INSERT INTO public.orders (id, tenant_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id, images) VALUES
  ('98900000-0000-4000-8000-000000000001', 'a8900000-0000-4000-8000-000000000001', 'عميل', 1, now() + interval '9 days', 900, 0, 'measurements_taken', 'order_received', 'tailoring', 'b8900000-0000-4000-8000-000000000001',
   '["a8900000-0000-4000-8000-000000000001/98900000-0000-4000-8000-000000000001/1.webp", "a8900000-0000-4000-8000-000000000001/98900000-0000-4000-8000-000000000001/2.webp"]'::jsonb);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d8900000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.set_order_image_tags('98900000-0000-4000-8000-000000000001',
    '{"a8900000-0000-4000-8000-000000000001/98900000-0000-4000-8000-000000000001/1.webp": "before", "a8900000-0000-4000-8000-000000000001/98900000-0000-4000-8000-000000000001/2.webp": "after"}'::jsonb)
$$, 'the first photo «قبل», the second «بعد»');
SELECT throws_ok($$
  SELECT public.set_order_image_tags('98900000-0000-4000-8000-000000000001', '{"someone/else/3.webp": "before"}'::jsonb)
$$, '22023', NULL, 'only the order''s own photos');
SELECT throws_ok($$
  SELECT public.set_order_image_tags('98900000-0000-4000-8000-000000000001',
    '{"a8900000-0000-4000-8000-000000000001/98900000-0000-4000-8000-000000000001/1.webp": "maybe"}'::jsonb)
$$, '22023', NULL, '«قبل» or «بعد» only');
RESET ROLE;
SELECT is((SELECT image_tags ->> 'a8900000-0000-4000-8000-000000000001/98900000-0000-4000-8000-000000000001/2.webp' FROM public.orders WHERE id = '98900000-0000-4000-8000-000000000001'),
  'after', 'saved with the order');
SELECT ok(EXISTS (SELECT 1 FROM public.vertical_field_schemas WHERE vertical_key = 'furniture' AND field_key = 'condition_on_receipt'),
  'a furniture piece has «حالتها عند الاستلام»');
SELECT * FROM finish();
ROLLBACK;
