-- seen-order-invoice-note-task.md, phase 1: the order's own note for its invoice. Saved with the order (trimmed,
-- at most 200 characters, empty is none), copied into the tax invoice when it is issued and kept there, so a
-- later change to the order never changes an issued invoice. Before the invoice it is edited with the order;
-- after it, the server refuses a different note. The operator's notes stay out of the invoice.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/order_invoice_note_test.sql
BEGIN;
SELECT plan(13);

SET session_replication_role = replica;

INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate, tax_settings) VALUES
  ('a1a70000-0000-4000-8000-000000000001', 'Invoice Note Shop', 'note-shop@example.invalid', '0500027001', 'active', true, 'mens_tailoring',
   '300000000000003', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}');

INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b1a70000-0000-4000-8000-000000000001', 'a1a70000-0000-4000-8000-000000000001', 'Main', 'Test', true);

INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c1a70000-0000-4000-8000-000000000001', 'a1a70000-0000-4000-8000-000000000001', 'd1a70000-0000-4000-8000-000000000001',
   'Owner', 'note-owner@example.invalid', 'owner', NULL, 'active', 'b1a70000-0000-4000-8000-000000000001');

INSERT INTO public.customers (id, tenant_id, name, phone, measurements) VALUES
  ('e1a70000-0000-4000-8000-000000000001', 'a1a70000-0000-4000-8000-000000000001', 'Note Customer', '0500027011', '{}'::jsonb);

INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status) VALUES
  ('51a70000-0000-4000-8000-000000000001', 'a1a70000-0000-4000-8000-000000000001', 'b1a70000-0000-4000-8000-000000000001',
   'c1a70000-0000-4000-8000-000000000001', 'Owner', 0, 'open');

SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d1a70000-0000-4000-8000-000000000001"}';

-- An order with a deposit: its invoice is issued at once, with the note in it.
SELECT public.create_tailoring_order('11a70000-0000-4000-8000-000000000001'::uuid,
  '{"customer_id":"e1a70000-0000-4000-8000-000000000001","paid_amount":30,"payment_method":"cash","notes":"الكبك مزدوج","invoice_note":"  الاستلام بعد العيد\nوالقماش من العميل  "}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
-- An order with nothing paid and no note: no invoice yet.
SELECT public.create_tailoring_order('11a70000-0000-4000-8000-000000000002'::uuid,
  '{"customer_id":"e1a70000-0000-4000-8000-000000000001","paid_amount":0,"payment_method":"cash_on_delivery","invoice_note":"   "}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);

CREATE TEMP TABLE t_paid ON COMMIT DROP AS
  SELECT id AS order_id FROM public.orders WHERE id = '11a70000-0000-4000-8000-000000000001';
CREATE TEMP TABLE t_open ON COMMIT DROP AS
  SELECT id AS order_id FROM public.orders WHERE id = '11a70000-0000-4000-8000-000000000002';

-- 1-2: saved trimmed, its new line kept; blank is none.
SELECT is((SELECT invoice_note FROM public.orders WHERE id = (SELECT order_id FROM t_paid)),
  E'الاستلام بعد العيد\nوالقماش من العميل', 'the note is saved trimmed, with its new line');
SELECT is((SELECT invoice_note FROM public.orders WHERE id = (SELECT order_id FROM t_open)), NULL,
  'a blank note is saved as none');

-- 3-4: the invoice carries the note; the operator's notes are not in it.
SELECT is((SELECT public.app_invoice_notes_meta(notes)->>'invoice_note' FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_paid)),
  E'الاستلام بعد العيد\nوالقماش من العميل', 'the issued invoice keeps the order''s note');
SELECT is((SELECT position('الكبك مزدوج' IN notes) FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_paid)), 0,
  'the operator''s notes are not in the invoice');

-- 5: at most 200 characters.
SELECT throws_ok(format($$ SELECT public.create_tailoring_order('11a70000-0000-4000-8000-000000000003'::uuid,
  %L::jsonb, '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb) $$,
  jsonb_build_object('customer_id', 'e1a70000-0000-4000-8000-000000000001', 'paid_amount', 0,
    'payment_method', 'cash_on_delivery', 'invoice_note', repeat('ن', 201))::text),
  '23514', NULL, 'a note of 201 characters is refused');

-- 6-7: before the invoice the note changes with the order, and the history says so.
SELECT lives_ok(format($$ SELECT public.update_tailoring_order('11a70000-0000-4000-8000-000000000004'::uuid, %L::uuid,
  '{"invoice_note":"التسليم قبل الخميس"}'::jsonb, NULL, NULL) $$, (SELECT order_id FROM t_open)),
  'an order with no invoice takes a new note');
SELECT is((SELECT invoice_note FROM public.orders WHERE id = (SELECT order_id FROM t_open)), 'التسليم قبل الخميس',
  'the new note is saved');
SELECT ok((SELECT bool_or(notes LIKE '%ملاحظة الفاتورة%') FROM public.order_history WHERE order_id = (SELECT order_id FROM t_open)),
  'the history names «ملاحظة الفاتورة»');

-- 9-11: after the invoice a different note is refused; the same note, sent again with other changes, is not.
SELECT throws_matching(format($$ SELECT public.update_tailoring_order('11a70000-0000-4000-8000-000000000005'::uuid, %L::uuid,
  '{"invoice_note":"ملاحظة أخرى"}'::jsonb, NULL, NULL) $$, (SELECT order_id FROM t_paid)),
  'الفاتورة صدرت، الملاحظة ما تتغير', 'after the invoice a different note is refused');
SELECT lives_ok(format($$ SELECT public.update_tailoring_order('11a70000-0000-4000-8000-000000000006'::uuid, %L::uuid,
  %L::jsonb, NULL, NULL) $$, (SELECT order_id FROM t_paid),
  jsonb_build_object('notes', 'الكبك مفرد', 'invoice_note', E'الاستلام بعد العيد\nوالقماش من العميل')::text),
  'the same note sent again with the operator''s notes is not refused');
SELECT is((SELECT notes FROM public.orders WHERE id = (SELECT order_id FROM t_paid)), 'الكبك مفرد',
  'and the operator''s notes change');

-- 12: the invoice keeps its own copy even if the order's column changes behind it.
RESET ROLE;
UPDATE public.orders SET invoice_note = 'شيء آخر' WHERE id = (SELECT order_id FROM t_paid);
SELECT is((SELECT public.app_invoice_notes_meta(notes)->>'invoice_note' FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_paid)),
  E'الاستلام بعد العيد\nوالقماش من العميل', 'a later change to the order leaves the invoice''s note as issued');

-- 13: an order without a note, paid: its invoice has no note key at all (the invoice is as before).
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d1a70000-0000-4000-8000-000000000001"}';
SELECT public.create_tailoring_order('11a70000-0000-4000-8000-000000000008'::uuid,
  '{"customer_id":"e1a70000-0000-4000-8000-000000000001","paid_amount":40,"payment_method":"cash"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
RESET ROLE;
SELECT is((SELECT public.app_invoice_notes_meta(notes) ? 'invoice_note' FROM public.tax_invoices WHERE order_id = '11a70000-0000-4000-8000-000000000008'),
  false, 'an order with no note gives an invoice with no note in it');

SELECT * FROM finish();
ROLLBACK;
