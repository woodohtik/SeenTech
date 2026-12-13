-- seen-open-verticals-task.md, shared item 3 and wave 2 item 4: quotes.
-- A quote has lines in every option (delivery) and lines per option (a sofa
-- in velvet, or in leather); the customer opens its link, sees each option's
-- total, and approves one with their name; the shop turns it into an order
-- with a deposit. The public side is the server's only (service role).
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/quotes_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(12);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('aa100000-0000-4000-8000-000000000001', 'Quote Shop', 'quo-shop@example.invalid', '0500010001', 'active', true, 'furniture'),
  ('aa100000-0000-4000-8000-000000000002', 'Other Shop', 'quo-other@example.invalid', '0500010002', 'active', true, 'furniture');
-- seen-simplified-invoice-no-trn-task.md: a shop's VAT is now on by default; this test's
-- sums are without tax, as they were written, so its shops say tax off.
UPDATE public.tenants SET is_tax_enabled = false WHERE id IN ('aa100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000002');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('ba100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('ba100000-0000-4000-8000-000000000002', 'aa100000-0000-4000-8000-000000000002', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('ca100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'da100000-0000-4000-8000-000000000001', 'Owner', 'quo-own@example.invalid', 'owner', NULL, 'active', 'ba100000-0000-4000-8000-000000000001'),
  ('ca100000-0000-4000-8000-000000000002', 'aa100000-0000-4000-8000-000000000002', 'da100000-0000-4000-8000-000000000002', 'Other', 'quo-oth@example.invalid', 'owner', NULL, 'active', 'ba100000-0000-4000-8000-000000000002');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('ea100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'عميل الكنب', '0500010003');
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, is_service) VALUES
  ('fa100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'توصيل وتركيب', 'other', 'other', 'piece', 'piece', 1, 'QUO-S1', 100, true);
SET session_replication_role = DEFAULT;

-- The shop writes the quote: delivery in every option; A velvet 2000, B leather 3000.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"da100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  INSERT INTO public.quotes (id, tenant_id, customer_id, customer_name, status, valid_until, deposit_percent)
  VALUES ('9a100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'ea100000-0000-4000-8000-000000000001', 'عميل الكنب',
          'sent', current_date + 7, 30);
  INSERT INTO public.quote_lines (quote_id, tenant_id, option_key, kind, item_id, name, quantity, price, sort) VALUES
    ('9a100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', NULL, 'service', 'fa100000-0000-4000-8000-000000000001', 'توصيل وتركيب', 1, 100, 1);
  INSERT INTO public.quote_lines (quote_id, tenant_id, option_key, kind, garment_type, name, quantity, price, attributes, sort) VALUES
    ('9a100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'أ', 'piece', 'كنب', 'كنب — مخمل', 1, 2000, '{"piece_type":"كنب","upholstery_fabric":"مخمل"}', 2),
    ('9a100000-0000-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'ب', 'piece', 'كنب', 'كنب — جلد', 1, 3000, '{"piece_type":"كنب","upholstery_fabric":"جلد"}', 3);
$$, 'the shop writes a quote with two options');
SELECT ok((SELECT quote_number FROM public.quotes WHERE id = '9a100000-0000-4000-8000-000000000001') = 1, 'its number is the shop''s first');
SET LOCAL request.jwt.claims = '{"sub":"da100000-0000-4000-8000-000000000002"}';
SELECT is((SELECT count(*) FROM public.quotes), 0::bigint, 'another shop sees none of it');
RESET ROLE;

-- The link, as the server reads it.
SELECT is((SELECT jsonb_path_query_array(public.quote_public_view((SELECT token FROM public.quotes WHERE id = '9a100000-0000-4000-8000-000000000001')),
                                         '$.options[*].total')::text), '[2100.00, 3100.00]',
  'each option''s total with the lines every option has: 2100 and 3100');
SELECT ok(NOT has_function_privilege('anon', 'public.quote_public_view(uuid)', 'execute')
      AND NOT has_function_privilege('authenticated', 'public.quote_public_respond(uuid, text, text, text, text)', 'execute'),
  'only the server reads and answers a quote');

SELECT lives_ok($$
  SELECT public.quote_public_respond((SELECT token FROM public.quotes WHERE id = '9a100000-0000-4000-8000-000000000001'), 'approve', 'ب', 'عميل الكنب', NULL)
$$, 'the customer approves option B with their name');
SELECT is((SELECT status || '|' || chosen_option || '|' || responded_name || '|' || (responded_at IS NOT NULL)::text FROM public.quotes WHERE id = '9a100000-0000-4000-8000-000000000001'),
  'approved|ب|عميل الكنب|true', 'saved with the option, the name and the time');
SELECT throws_ok($$
  SELECT public.quote_public_respond((SELECT token FROM public.quotes WHERE id = '9a100000-0000-4000-8000-000000000001'), 'reject', NULL, 'x y', NULL)
$$, '22023', NULL, 'an answered quote takes no second answer');

-- The shop turns it into an order with the 30% deposit.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"da100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.convert_quote_to_order('9a100000-0000-4000-8000-000000000001', '9b100000-0000-4000-8000-000000000001', 0)
$$, 'the approved quote becomes an order');
SELECT throws_ok($$
  SELECT public.convert_quote_to_order('9a100000-0000-4000-8000-000000000001', gen_random_uuid(), 0)
$$, '22023', NULL, 'once only');
RESET ROLE;
SELECT is((SELECT o.total_amount || '|' || (SELECT count(*) FROM public.order_items i WHERE i.order_id = o.id)
                 || '|' || (SELECT string_agg(i.type::text || ':' || i.name, ',' ORDER BY i.type) FROM public.order_items i WHERE i.order_id = o.id)
             FROM public.orders o WHERE o.id = '9b100000-0000-4000-8000-000000000001'),
  '3100.00|2|custom:كنب,ready_made:توصيل وتركيب', 'the order has option B''s sofa and the delivery, at 3100');
SELECT is((SELECT status || '|' || (order_id = '9b100000-0000-4000-8000-000000000001')::text FROM public.quotes WHERE id = '9a100000-0000-4000-8000-000000000001'),
  'converted|true', 'and the quote points to it');

SELECT * FROM finish();
ROLLBACK;
