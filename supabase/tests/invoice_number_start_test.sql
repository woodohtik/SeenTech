-- seen-quickstart-settings-invoice-numbers-task.md, phase 3: the owner sets
-- the next invoice's number; never at or below an invoice already issued, nor
-- inside a block reserved for a device selling offline; only with settings.tax;
-- each change written in the shop's activity log; the next sale takes it.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/invoice_number_start_test.sql
BEGIN;
SELECT plan(19);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a1a70000-0000-4000-8000-000000000001', 'Numbering Shop', 'num-shop@example.invalid', '0500031001', 'active', true, 'mens_tailoring'),
  ('a1a70000-0000-4000-8000-000000000002', 'New Shop', 'num-new@example.invalid', '0500031002', 'active', true, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('c1a70000-0000-4000-8000-000000000001', 'a1a70000-0000-4000-8000-000000000001', 'd1a70000-0000-4000-8000-000000000001', 'صاحب المحل', 'num-own@example.invalid', 'owner', 'active'),
  ('c1a70000-0000-4000-8000-000000000002', 'a1a70000-0000-4000-8000-000000000001', 'd1a70000-0000-4000-8000-000000000002', 'المدير', 'num-man@example.invalid', 'manager', 'active'),
  ('c1a70000-0000-4000-8000-000000000004', 'a1a70000-0000-4000-8000-000000000001', 'd1a70000-0000-4000-8000-000000000004', 'الكاشير', 'num-cash@example.invalid', 'cashier', 'active'),
  ('c1a70000-0000-4000-8000-000000000003', 'a1a70000-0000-4000-8000-000000000002', 'd1a70000-0000-4000-8000-000000000003', 'صاحب المحل الجديد', 'num-own2@example.invalid', 'owner', 'active');
-- Shop 1 has issued up to INV-144 (and one number that is not «INV-<n>», ignored); its counter is at 145.
-- It also has two numbers from the old offline fallback, a timestamp past the counter's range
-- (the staging trial, 13 Dec: «noman Store» had INV-1794168970520320 and INV-8403100313):
-- the counter never reaches them and no start past 999999999 is allowed, so they do not count.
INSERT INTO public.tax_invoices (tenant_id, invoice_number, subtotal, total_amount) VALUES
  ('a1a70000-0000-4000-8000-000000000001', 'INV-143', 100, 115),
  ('a1a70000-0000-4000-8000-000000000001', 'INV-144', 100, 115),
  ('a1a70000-0000-4000-8000-000000000001', 'OLD-99999', 100, 115),
  ('a1a70000-0000-4000-8000-000000000001', 'INV-1794168970520320', 100, 115),
  ('a1a70000-0000-4000-8000-000000000001', 'INV-8403100313', 100, 115);
INSERT INTO public.tenant_order_counters (tenant_id, next_order_number, next_invoice_number) VALUES
  ('a1a70000-0000-4000-8000-000000000001', 60, 145);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;

-- 1: the cashier has no settings at all.
SET LOCAL request.jwt.claims = '{"sub":"d1a70000-0000-4000-8000-000000000004"}';
SELECT throws_ok($$ SELECT public.get_invoice_numbering() $$, '42501', NULL, 'the cashier (no settings.view) does not read it');

-- 2-5: the manager sees the numbering but may not change it.
SET LOCAL request.jwt.claims = '{"sub":"d1a70000-0000-4000-8000-000000000002"}';
SELECT is((public.get_invoice_numbering()->>'last_issued')::bigint, 144::bigint, 'the last invoice issued is INV-144 (OLD-99999 is not one of the series)');
SELECT ok((public.get_invoice_numbering()->>'min_allowed')::bigint <= 999999999,
  'an old timestamp number (INV-1794168970520320) does not push the lowest start past what may be set');
SELECT is((public.get_invoice_numbering()->>'can_change')::boolean, false, 'the manager has no settings.tax: reads, cannot change');
SELECT throws_ok($$ SELECT public.set_invoice_number_start(1000) $$, '42501', NULL, 'the manager''s change is refused');

-- 6-14: the owner.
SET LOCAL request.jwt.claims = '{"sub":"d1a70000-0000-4000-8000-000000000001"}';
SELECT is((public.get_invoice_numbering()->>'min_allowed')::bigint, 145::bigint, 'the lowest start allowed is 145');
SELECT throws_like($$ SELECT public.set_invoice_number_start(5) $$, '%أكبر من آخر فاتورة صدرت (144)%', '5, below the last invoice, is refused');
SELECT throws_like($$ SELECT public.set_invoice_number_start(144) $$, '%أكبر من آخر فاتورة صدرت (144)%', '144, the last invoice itself, is refused');
SELECT throws_like($$ SELECT public.set_invoice_number_start(1000000000) $$, '%من 1 إلى 999999999%', 'a number past 999999999 is refused');
SELECT is(public.set_invoice_number_start(1000), '{"previous": 145, "next": 1000, "min_allowed": 145}'::jsonb,
  '1000 is accepted: from 145 to 1000');
-- The allocators are the sale functions' own (not granted to clients): called here as they are, by the database's owner.
RESET ROLE;
SELECT is((SELECT invoice_number FROM public.allocate_tenant_sale_numbers('a1a70000-0000-4000-8000-000000000001')), 1000::bigint,
  'the next sale takes INV-1000');
SELECT is(public.allocate_tenant_invoice_number('a1a70000-0000-4000-8000-000000000001'), 1001::bigint, 'and the one after, INV-1001');
SET LOCAL ROLE authenticated;
SELECT is((SELECT details FROM public.employee_activity_logs WHERE tenant_id = 'a1a70000-0000-4000-8000-000000000001' AND action = 'set_invoice_number_start'),
  'ترقيم الفواتير: الفاتورة الجاية كانت INV-145 وصارت INV-1000', 'the change is in the activity log, from and to');
SELECT is((SELECT staff_name FROM public.employee_activity_logs WHERE tenant_id = 'a1a70000-0000-4000-8000-000000000001' AND action = 'set_invoice_number_start'),
  'صاحب المحل', 'with who made it');

-- 15-17: a device reserves numbers for selling offline: they are taken.
SELECT is((public.reserve_offline_numbers('device-numbering-1', 20)->>'invoice_from')::bigint, 1002::bigint, 'a device reserves INV-1002 to INV-1021');
SELECT throws_like($$ SELECT public.set_invoice_number_start(1010) $$, '%محجوزة لجهاز يبيع بدون إنترنت (حتى 1021)%',
  '1010, inside the device''s block, is refused');
SELECT lives_ok($$ SELECT public.set_invoice_number_start(1022) $$, '1022, past the block, is accepted');

-- 18-19: a new shop with no invoice may start anywhere from 1.
SET LOCAL request.jwt.claims = '{"sub":"d1a70000-0000-4000-8000-000000000003"}';
SELECT is(public.get_invoice_numbering() - 'can_change', '{"last_issued": null, "reserved_to": null, "next": 1, "min_allowed": 1}'::jsonb,
  'a new shop: nothing issued, the next is 1');
SELECT is((public.set_invoice_number_start(500)->>'next')::bigint, 500::bigint, 'and it may start at 500');

SELECT * FROM finish();
ROLLBACK;
