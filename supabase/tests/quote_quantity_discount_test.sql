-- seen-open-verticals-task.md, wave 3 (item 2): a quote line's quantity
-- discount -- 200 shirts at 50 less 10% = 45 each -- in the link's totals
-- and in the order it becomes.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/quote_quantity_discount_test.sql
BEGIN;
SELECT plan(4);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('af100000-0000-4000-8000-000000000001', 'Uniform Shop', 'qd-shop@example.invalid', '0500015001', 'active', true, 'specialty_clothing');
-- seen-simplified-invoice-no-trn-task.md: a shop's VAT is now on by default; this test's
-- sums are without tax, as they were written, so its shops say tax off.
UPDATE public.tenants SET is_tax_enabled = false WHERE id IN ('af100000-0000-4000-8000-000000000001');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bf100000-0000-4000-8000-000000000001', 'af100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cf100000-0000-4000-8000-000000000001', 'af100000-0000-4000-8000-000000000001', 'df100000-0000-4000-8000-000000000001', 'Owner', 'qd-own@example.invalid', 'owner', NULL, 'active', 'bf100000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('ef100000-0000-4000-8000-000000000001', 'af100000-0000-4000-8000-000000000001', 'مدرسة', '0500015002');
INSERT INTO public.quotes (id, tenant_id, customer_id, customer_name, status, valid_until, quote_number) VALUES
  ('9f100000-0000-4000-8000-000000000001', 'af100000-0000-4000-8000-000000000001', 'ef100000-0000-4000-8000-000000000001', 'مدرسة', 'approved', current_date + 7, 1);
INSERT INTO public.quote_lines (quote_id, tenant_id, kind, garment_type, name, quantity, price, discount_percent, sort) VALUES
  ('9f100000-0000-4000-8000-000000000001', 'af100000-0000-4000-8000-000000000001', 'piece', 'قميص', 'قميص مدرسي', 200, 50, 10, 1);
SET session_replication_role = DEFAULT;

SELECT throws_ok($$ UPDATE public.quote_lines SET discount_percent = 120 WHERE quote_id = '9f100000-0000-4000-8000-000000000001' $$, '23514', NULL, 'a discount up to 100%');
SELECT is((SELECT jsonb_path_query_first(public.quote_public_view((SELECT token FROM public.quotes WHERE id = '9f100000-0000-4000-8000-000000000001')), '$.options[0].total')::text),
  '9000.00', 'the link''s total: 200 x 45');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"df100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$ SELECT public.convert_quote_to_order('9f100000-0000-4000-8000-000000000001', '9f200000-0000-4000-8000-000000000001', 0) $$, 'the quote becomes an order');
RESET ROLE;
SELECT is((SELECT price::text FROM public.order_items WHERE order_id = '9f200000-0000-4000-8000-000000000001'), '45.00', 'each shirt at 45 on the order');

SELECT * FROM finish();
ROLLBACK;
