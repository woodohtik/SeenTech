-- seen-open-verticals-task.md, wave 3 (item 5): the design approval link.
-- The shop sends the customer the design photos; the customer approves or
-- asks for a change, with a name; a specialty order does not pass «اعتماد
-- التصميم» without that approval or a manager's override.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/design_approval_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(10);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ac100000-0000-4000-8000-000000000001', 'Uniform Shop', 'des-shop@example.invalid', '0500012001', 'active', true, 'specialty_clothing');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bc100000-0000-4000-8000-000000000001', 'ac100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cc100000-0000-4000-8000-000000000001', 'ac100000-0000-4000-8000-000000000001', 'dc100000-0000-4000-8000-000000000001', 'Owner', 'des-own@example.invalid', 'owner', NULL, 'active', 'bc100000-0000-4000-8000-000000000001'),
  ('cc100000-0000-4000-8000-000000000002', 'ac100000-0000-4000-8000-000000000001', 'dc100000-0000-4000-8000-000000000002', 'Tailor', 'des-tai@example.invalid', 'tailor', NULL, 'active', 'bc100000-0000-4000-8000-000000000001');
INSERT INTO public.orders (id, tenant_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id, images) VALUES
  ('9c100000-0000-4000-8000-000000000001', 'ac100000-0000-4000-8000-000000000001', 'مدرسة', 1, now() + interval '9 days', 900, 0, 'measurements_taken', 'design_approval', 'tailoring', 'bc100000-0000-4000-8000-000000000001',
   '["ac100000-0000-4000-8000-000000000001/9c100000-0000-4000-8000-000000000001/logo.webp"]'::jsonb),
  ('9c100000-0000-4000-8000-000000000002', 'ac100000-0000-4000-8000-000000000001', 'شركة', 2, now() + interval '9 days', 900, 0, 'measurements_taken', 'design_approval', 'tailoring', 'bc100000-0000-4000-8000-000000000001', '[]'::jsonb);
SET session_replication_role = DEFAULT;

-- The gate.
SELECT throws_ok($$
  UPDATE public.orders SET status = 'cutting', status_key = 'cutting' WHERE id = '9c100000-0000-4000-8000-000000000001'
$$, '22023', NULL, 'no cutting before the customer approves the design');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dc100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.request_design_approval('9c100000-0000-4000-8000-000000000001',
    '["ac100000-0000-4000-8000-000000000001/9c100000-0000-4000-8000-000000000001/logo.webp"]'::jsonb)
$$, 'the shop sends the design for approval');
SELECT throws_ok($$
  SELECT public.request_design_approval('9c100000-0000-4000-8000-000000000001', '["elsewhere/x.webp"]'::jsonb)
$$, '22023', NULL, 'only the order''s own photos');
RESET ROLE;

SELECT is((SELECT jsonb_array_length(public.design_public_view((SELECT design_token FROM public.orders WHERE id = '9c100000-0000-4000-8000-000000000001'))->'images')),
  1, 'the link shows the design');
SELECT ok(NOT has_function_privilege('anon', 'public.design_public_view(uuid)', 'execute')
      AND NOT has_function_privilege('authenticated', 'public.design_public_respond(uuid, text, text, text)', 'execute'),
  'only the server reads and answers it');
SELECT lives_ok($$
  SELECT public.design_public_respond((SELECT design_token FROM public.orders WHERE id = '9c100000-0000-4000-8000-000000000001'), 'approve', 'مديرة المدرسة', NULL)
$$, 'the customer approves it with their name');
SELECT is((SELECT design_status || '|' || design_responded_name FROM public.orders WHERE id = '9c100000-0000-4000-8000-000000000001'),
  'approved|مديرة المدرسة', 'saved with who approved');
SELECT lives_ok($$
  UPDATE public.orders SET status = 'cutting', status_key = 'cutting' WHERE id = '9c100000-0000-4000-8000-000000000001'
$$, 'then the order goes to cutting');

-- The override: the manager's, not a tailor's.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dc100000-0000-4000-8000-000000000002"}';
SELECT throws_ok($$
  SELECT public.override_design_approval('9c100000-0000-4000-8000-000000000002', 'اعتماد هاتفي')
$$, '42501', NULL, 'a tailor cannot pass the design by hand');
SET LOCAL request.jwt.claims = '{"sub":"dc100000-0000-4000-8000-000000000001"}';
SELECT public.override_design_approval('9c100000-0000-4000-8000-000000000002', 'اعتمده بالهاتف');
RESET ROLE;
SELECT lives_ok($$
  UPDATE public.orders SET status = 'cutting', status_key = 'cutting' WHERE id = '9c100000-0000-4000-8000-000000000002'
$$, 'the owner''s override lets the order on');

SELECT * FROM finish();
ROLLBACK;
