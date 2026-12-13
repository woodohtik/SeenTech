-- Rollback of 20270226000000_invoice_number_start.sql: the three new functions
-- go. The counter keeps whatever number was set (lowering it could reuse a
-- number); the functions that hand out numbers were never changed.
DROP FUNCTION IF EXISTS public.set_invoice_number_start(bigint);
DROP FUNCTION IF EXISTS public.get_invoice_numbering();
DROP FUNCTION IF EXISTS public.app_invoice_numbering(uuid);
