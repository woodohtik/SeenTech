-- seen-reports-by-role-study.md, phase 2 (ف3; question 11's default): a
-- branch manager reads their own branch only -- from a screen, a link or a
-- direct request.
--
-- app_current_branch_scope(): the branch the caller is locked to, or NULL for
-- everyone else. Locked: a branch manager (staff.role, after a PIN switch the
-- employee switched to) with a branch, in a shop with two branches or more. A
-- one-branch shop has nothing to hide (its rows often carry no branch), and a
-- branch manager with no branch reads the whole shop, as before.
--
-- The lock is RESTRICTIVE read policies added beside the existing ones (they
-- are not rewritten): a row of another branch -- or, in a locked shop, one
-- with no branch -- is not there for the locked caller. Rows hanging off an
-- order or a shift follow it (the EXISTS reads orders/shifts under their own
-- policies). Everyone else is untouched: the first test is NULL.
--
-- Three read functions that bypass the policies (SECURITY DEFINER) apply it
-- themselves; redefined from supabase/schema/functions/ (CLAUDE.md rule 3),
-- each only gains the lock:
--   get_shift_cash_balance, order_delivery_remaining: another branch's
--     shift/order is not found;
--   get_tenant_financial_summary: p_branch_id becomes the caller's branch.
--
-- Writes are not changed here (they go through the order/shift RPCs).
-- Rollback: supabase/rollbacks/20270210_branch_manager_scope.down.sql

CREATE OR REPLACE FUNCTION public.app_current_branch_scope()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT s.branch_id
    FROM public.staff s
   WHERE s.id = public.app_current_staff_id()
     AND s.role = 'branch_manager'
     AND s.branch_id IS NOT NULL
     AND (SELECT count(*) FROM public.branches b WHERE b.tenant_id = s.tenant_id) >= 2;
$function$;

REVOKE ALL ON FUNCTION public.app_current_branch_scope() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_current_branch_scope() TO authenticated, service_role;

DROP POLICY IF EXISTS orders_branch_scope ON public.orders;
CREATE POLICY orders_branch_scope ON public.orders AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR branch_id = (SELECT public.app_current_branch_scope()));

DROP POLICY IF EXISTS shifts_branch_scope ON public.shifts;
CREATE POLICY shifts_branch_scope ON public.shifts AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR branch_id = (SELECT public.app_current_branch_scope()));

DROP POLICY IF EXISTS appointments_branch_scope ON public.appointments;
CREATE POLICY appointments_branch_scope ON public.appointments AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL
    OR appointments.branch_id = (SELECT public.app_current_branch_scope())
    OR (appointments.branch_id IS NULL AND appointments.order_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = appointments.order_id)));

DROP POLICY IF EXISTS payments_branch_scope ON public.payments;
CREATE POLICY payments_branch_scope ON public.payments AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL
    OR (payments.order_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = payments.order_id))
    OR (payments.order_id IS NULL AND EXISTS (SELECT 1 FROM public.shifts s WHERE s.id = payments.shift_id)));

DROP POLICY IF EXISTS sales_returns_branch_scope ON public.sales_returns;
CREATE POLICY sales_returns_branch_scope ON public.sales_returns AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL
    OR (sales_returns.order_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = sales_returns.order_id))
    OR (sales_returns.order_id IS NULL AND EXISTS (SELECT 1 FROM public.shifts s WHERE s.id = sales_returns.shift_id)));

DROP POLICY IF EXISTS sales_return_items_branch_scope ON public.sales_return_items;
CREATE POLICY sales_return_items_branch_scope ON public.sales_return_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.sales_returns r WHERE r.id = sales_return_items.return_id));

DROP POLICY IF EXISTS shift_entries_branch_scope ON public.shift_entries;
CREATE POLICY shift_entries_branch_scope ON public.shift_entries AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.shifts s WHERE s.id = shift_entries.shift_id));

DROP POLICY IF EXISTS order_items_branch_scope ON public.order_items;
CREATE POLICY order_items_branch_scope ON public.order_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id));

DROP POLICY IF EXISTS order_history_branch_scope ON public.order_history;
CREATE POLICY order_history_branch_scope ON public.order_history AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_history.order_id));

DROP POLICY IF EXISTS order_deliveries_branch_scope ON public.order_deliveries;
CREATE POLICY order_deliveries_branch_scope ON public.order_deliveries AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_deliveries.order_id));

DROP POLICY IF EXISTS order_people_branch_scope ON public.order_people;
CREATE POLICY order_people_branch_scope ON public.order_people AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_people.order_id));

DROP POLICY IF EXISTS fabric_shortages_branch_scope ON public.fabric_shortages;
CREATE POLICY fabric_shortages_branch_scope ON public.fabric_shortages AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = fabric_shortages.order_id));

DROP POLICY IF EXISTS tax_invoices_branch_scope ON public.tax_invoices;
CREATE POLICY tax_invoices_branch_scope ON public.tax_invoices AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = tax_invoices.order_id));

DROP POLICY IF EXISTS quotes_branch_scope ON public.quotes;
CREATE POLICY quotes_branch_scope ON public.quotes AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL OR quotes.order_id IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = quotes.order_id));

CREATE OR REPLACE FUNCTION public.get_shift_cash_balance(p_shift_id uuid)
 RETURNS TABLE(opening numeric, sales numeric, deposits numeric, withdrawals numeric, returns numeric, total numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    COALESCE(s.opening_balance, 0)::numeric AS opening,
    COALESCE(sales.amt, 0)::numeric AS sales,
    COALESCE(deposits.amt, 0)::numeric AS deposits,
    COALESCE(payouts.amt, 0)::numeric AS withdrawals,
    COALESCE(returns.amt, 0)::numeric AS returns,
    ROUND(
      COALESCE(s.opening_balance, 0)
      + COALESCE(sales.amt, 0)
      + COALESCE(deposits.amt, 0)
      - COALESCE(returns.amt, 0)
      - COALESCE(payouts.amt, 0)
    , 2)::numeric AS total
  FROM public.shifts s
  LEFT JOIN LATERAL (
    SELECT SUM(p.amount) AS amt FROM public.payments p
    WHERE p.shift_id = s.id AND p.tenant_id = s.tenant_id AND p.method = 'cash'
  ) sales ON true
  LEFT JOIN LATERAL (
    SELECT SUM(r.refunded_amount) AS amt FROM public.sales_returns r
    WHERE r.shift_id = s.id AND r.tenant_id = s.tenant_id AND r.refund_method = 'cash'
  ) returns ON true
  LEFT JOIN LATERAL (
    SELECT SUM(se.amount) AS amt FROM public.shift_entries se
    WHERE se.shift_id = s.id AND se.entry_type = 'deposit'
  ) deposits ON true
  LEFT JOIN LATERAL (
    SELECT SUM(se.amount) AS amt FROM public.shift_entries se
    WHERE se.shift_id = s.id AND se.entry_type = 'payout'
  ) payouts ON true
  WHERE s.id = p_shift_id
    AND s.tenant_id = public.app_current_tenant_id()
    AND ((SELECT public.app_current_branch_scope()) IS NULL OR s.branch_id = (SELECT public.app_current_branch_scope()));
$function$;

CREATE OR REPLACE FUNCTION public.order_delivery_remaining(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH own AS (
    SELECT o.id FROM public.orders o
     WHERE o.id = p_order_id AND (o.tenant_id = public.app_current_tenant_id() OR public.app_is_super_admin())
       AND ((SELECT public.app_current_branch_scope()) IS NULL OR o.branch_id = (SELECT public.app_current_branch_scope()))
  ), ordered AS (
    SELECT i.id AS line_id, NULLIF(c->>'size', '') AS size, floor((c->>'qty')::numeric)::int AS qty, i.created_at, t.ord
      FROM public.order_items i JOIN own ON own.id = i.order_id,
           jsonb_array_elements(CASE WHEN jsonb_typeof(i.attributes->'size_matrix') = 'array' THEN i.attributes->'size_matrix' ELSE '[]'::jsonb END) WITH ORDINALITY AS t(c, ord)
     WHERE i.type = 'custom' AND COALESCE((c->>'qty')::numeric, 0) >= 1
    UNION ALL
    SELECT i.id, NULL, floor(i.quantity)::int, i.created_at, 0
      FROM public.order_items i JOIN own ON own.id = i.order_id
     WHERE i.type = 'custom'
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(i.attributes->'size_matrix') = 'array' THEN i.attributes->'size_matrix' ELSE '[]'::jsonb END) c
                        WHERE COALESCE((c->>'qty')::numeric, 0) >= 1)
  ), delivered AS (
    SELECT (x->>'line_id')::uuid AS line_id, NULLIF(x->>'size', '') AS size, sum((x->>'qty')::int) AS qty
      FROM public.order_deliveries d JOIN own ON own.id = d.order_id, jsonb_array_elements(d.lines) x
     GROUP BY 1, 2
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('line_id', o.line_id, 'size', o.size, 'qty', o.qty - COALESCE(dl.qty, 0))
                            ORDER BY o.created_at, o.line_id, o.ord), '[]'::jsonb)
    FROM ordered o LEFT JOIN delivered dl ON dl.line_id = o.line_id AND dl.size IS NOT DISTINCT FROM o.size;
$function$;

CREATE OR REPLACE FUNCTION public.get_tenant_financial_summary(p_tenant_id uuid, p_date_from date, p_date_to date, p_branch_id uuid DEFAULT NULL::uuid, p_staff_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_tenant UUID;
  v_start         TIMESTAMPTZ;
  v_end           TIMESTAMPTZ;
  v_revenue       NUMERIC;
  v_tax           NUMERIC;
  v_order_count   BIGINT;
  v_expenses      NUMERIC;
  v_returns       NUMERIC;
  v_returns_tax   NUMERIC;
BEGIN
  v_caller_tenant := public.app_current_tenant_id();
  IF v_caller_tenant IS NULL OR v_caller_tenant <> p_tenant_id THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  -- seen-reports-by-role-study.md, phase 2: a branch manager's figures are
  -- their own branch's, whichever branch the request names.
  p_branch_id := COALESCE(public.app_current_branch_scope(), p_branch_id);

  -- p_date_from/p_date_to are Riyadh calendar dates (what a "من/إلى" date
  -- picker in the UI means) -- converting them AT TIME ZONE 'Asia/Riyadh'
  -- treats the plain timestamp as Riyadh wall-clock time and yields the
  -- correct UTC instant for midnight Riyadh, not midnight UTC. The upper
  -- bound is exclusive (midnight Riyadh the day AFTER p_date_to), so a
  -- sale at 23:59 Riyadh on the last day of the range is still included.
  v_start := p_date_from::timestamp AT TIME ZONE 'Asia/Riyadh';
  v_end   := (p_date_to + 1)::timestamp AT TIME ZONE 'Asia/Riyadh';

  SELECT COALESCE(SUM(o.total_amount), 0), COALESCE(SUM(o.tax_amount), 0), COUNT(*)
    INTO v_revenue, v_tax, v_order_count
    FROM public.orders o
   WHERE o.tenant_id = p_tenant_id
     AND o.status <> 'cancelled'
     AND o.order_date >= v_start AND o.order_date < v_end
     AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
     AND (p_staff_id IS NULL OR o.created_by = p_staff_id);

  -- Operating expenses: cash payouts logged against shifts -- the only
  -- tenant-wide expense ledger this system tracks outside supplier
  -- purchases (there is no `expenses` table; see the sprint 2 dashboard
  -- fixes commit for where that was being silently read as always-empty).
  -- P6 (MONEY-13): returns in the period come off revenue and output tax.
  SELECT COALESCE(SUM(sr.total_amount), 0),
         COALESCE(SUM(sr.total_amount - ROUND(sr.total_amount / (1 + COALESCE(o.tax_rate, 0)), 2)), 0)
    INTO v_returns, v_returns_tax
    FROM public.sales_returns sr
    JOIN public.orders o ON o.id = sr.order_id
   WHERE sr.tenant_id = p_tenant_id
     AND sr.returned_at >= v_start AND sr.returned_at < v_end
     AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
     AND (p_staff_id IS NULL OR o.created_by = p_staff_id);
  v_revenue := v_revenue - v_returns;
  v_tax := v_tax - v_returns_tax;

  -- P6 (MONEY-14): operating expenses are the drawer's manual payouts only --
  -- a supplier payment is already in the cost of goods, and a cancelled
  -- order's refund is already out of revenue -- and they follow the branch.
  SELECT COALESCE(SUM(se.amount), 0) INTO v_expenses
    FROM public.shift_entries se
    LEFT JOIN public.shifts sh ON sh.id = se.shift_id
   WHERE se.tenant_id = p_tenant_id
     AND se.entry_type = 'payout'
     AND COALESCE(se.source, 'manual') = 'manual'
     AND se.occurred_at >= v_start AND se.occurred_at < v_end
     AND (p_branch_id IS NULL OR sh.branch_id = p_branch_id);

  -- seen-permissions-fix-task.md Phase 5: the money only for whoever may see
  -- revenue (null, not an error, so a shared screen still loads).
  IF NOT (public.app_has_permission('dashboard.revenue') OR public.app_has_permission('reports.financial')) THEN
    v_revenue := NULL; v_tax := NULL; v_expenses := NULL; v_returns := NULL;
  END IF;

  RETURN jsonb_build_object(
    'revenue', v_revenue,
    'tax', v_tax,
    'order_count', v_order_count,
    'operating_expenses', v_expenses,
    'returns', v_returns,
    'date_from', p_date_from,
    'date_to', p_date_to
  );
END; $function$;
