-- seen-open-verticals-task.md, wave 3 (item 1) and shared item 7: the
-- organisation customer and the overdue list.
--
--   * customers: a contact person and phone, up to five delivery addresses,
--     and payment terms -- the deposit % and the days to pay the rest.
--   * list_overdue_orders: the orders whose balance is past due -- delivered
--     (or with a delivery note), something left to pay, and their delivery
--     date + the customer's days past today. It reads with the caller's own
--     rights (RLS: the shop's own orders and customers).
--
-- Test: supabase/tests/org_customers_test.sql
-- Rollback: supabase/rollbacks/20270126_org_customers.down.sql

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS contact_name text CHECK (contact_name IS NULL OR length(contact_name) <= 120);
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS contact_phone text CHECK (contact_phone IS NULL OR length(contact_phone) <= 30);
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS delivery_addresses text[] NOT NULL DEFAULT '{}' CHECK (cardinality(delivery_addresses) <= 5);
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS payment_deposit_percent numeric NOT NULL DEFAULT 0 CHECK (payment_deposit_percent >= 0 AND payment_deposit_percent <= 100);
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS payment_due_days integer NOT NULL DEFAULT 0 CHECK (payment_due_days >= 0 AND payment_due_days <= 365);

CREATE OR REPLACE FUNCTION public.list_overdue_orders()
RETURNS TABLE (order_id uuid, order_number bigint, customer_id uuid, customer_name text, remaining numeric, due_date date, days_late integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT o.id, o.order_number::bigint, o.customer_id, o.customer_name,
         (o.total_amount - COALESCE(o.paid_amount, 0))::numeric,
         (o.delivery_date::date + COALESCE(c.payment_due_days, 0)),
         (current_date - (o.delivery_date::date + COALESCE(c.payment_due_days, 0)))::int
    FROM public.orders o
    LEFT JOIN public.customers c ON c.id = o.customer_id
   WHERE o.status <> 'cancelled'
     AND o.total_amount - COALESCE(o.paid_amount, 0) > 0.009
     AND o.delivery_date IS NOT NULL
     AND (o.status = 'delivered' OR EXISTS (SELECT 1 FROM public.order_deliveries d WHERE d.order_id = o.id))
     AND o.delivery_date::date + COALESCE(c.payment_due_days, 0) < current_date
   ORDER BY 7 DESC
   LIMIT 200;
$$;
REVOKE ALL ON FUNCTION public.list_overdue_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_overdue_orders() TO authenticated;
