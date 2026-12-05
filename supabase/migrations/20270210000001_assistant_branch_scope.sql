-- seen-reports-by-role-study.md, phase 2 (ف3): the assistant answers a
-- branch manager with their branch's figures. It reads with the server's key
-- (no policies), so the server passes the branch (src/server/assistantTools.ts,
-- from app_current_branch_scope's rule) and these functions keep to it:
-- p_branch_id, NULL for the whole shop, as before. Redefined from
-- supabase/schema/functions/ (CLAUDE.md rule 3); each only gains the filter.
-- The old signatures are dropped (a defaulted parameter beside them would be
-- ambiguous) and the new ones stay closed to clients, as the old were
-- (20260910010000, 20270102000000).
-- Rollback: supabase/rollbacks/20270210_assistant_branch_scope.down.sql

DROP FUNCTION IF EXISTS public.assistant_get_sales_summary(uuid, date, date);
CREATE OR REPLACE FUNCTION public.assistant_get_sales_summary(p_tenant_id uuid, p_start date, p_end date, p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb;
BEGIN
  PERFORM public.app_assert_tenant_access(p_tenant_id);  -- SECURITY-02: a client may only reach its own shop
  SELECT jsonb_build_object(
    'totalSales', COALESCE(SUM(total_amount), 0),
    'totalRevenueCollected', COALESCE(SUM(paid_amount), 0),
    'totalTax', COALESCE(SUM(tax_amount), 0),
    'invoiceCount', COUNT(*)
  ) INTO result
  FROM orders
  WHERE tenant_id = p_tenant_id
    AND is_test IS NOT TRUE
    AND status <> 'cancelled'
    AND order_date::date BETWEEN p_start AND p_end
    AND (p_branch_id IS NULL OR branch_id = p_branch_id);
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.assistant_get_sales_summary(uuid, date, date, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_get_sales_summary(uuid, date, date, uuid) TO service_role;

DROP FUNCTION IF EXISTS public.assistant_get_top_selling_items(uuid, date, date, integer);
CREATE OR REPLACE FUNCTION public.assistant_get_top_selling_items(p_tenant_id uuid, p_start date, p_end date, p_limit integer DEFAULT 10, p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb;
BEGIN
  PERFORM public.app_assert_tenant_access(p_tenant_id);  -- SECURITY-02: a client may only reach its own shop
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO result
  FROM (
    SELECT
      oi.name,
      SUM(oi.quantity) AS total_quantity,
      SUM(COALESCE(oi.price, 0) * COALESCE(oi.quantity, 1)) AS total_revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.tenant_id = p_tenant_id
      AND o.tenant_id = p_tenant_id
      AND o.is_test IS NOT TRUE
      AND o.status <> 'cancelled'
      AND o.order_date::date BETWEEN p_start AND p_end
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
    GROUP BY oi.name
    ORDER BY total_quantity DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 50)
  ) t;
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.assistant_get_top_selling_items(uuid, date, date, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_get_top_selling_items(uuid, date, date, integer, uuid) TO service_role;

DROP FUNCTION IF EXISTS public.assistant_get_revenue_report(uuid, date, date);
CREATE OR REPLACE FUNCTION public.assistant_get_revenue_report(p_tenant_id uuid, p_start date, p_end date, p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb; by_method jsonb;
BEGIN
  PERFORM public.app_assert_tenant_access(p_tenant_id);  -- SECURITY-02: a client may only reach its own shop
  SELECT COALESCE(jsonb_object_agg(payment_method, method_total), '{}'::jsonb) INTO by_method
  FROM (
    SELECT payment_method, SUM(total_amount) AS method_total
    FROM orders
    WHERE tenant_id = p_tenant_id AND is_test IS NOT TRUE AND status <> 'cancelled'
      AND order_date::date BETWEEN p_start AND p_end
      AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    GROUP BY payment_method
  ) m;

  SELECT jsonb_build_object(
    'totalSales', COALESCE(SUM(total_amount), 0),
    'totalRevenueCollected', COALESCE(SUM(paid_amount), 0),
    'totalTax', COALESCE(SUM(tax_amount), 0),
    'totalDiscount', COALESCE(SUM(discount_amount), 0),
    'invoiceCount', COUNT(*),
    'averageOrderValue', CASE WHEN COUNT(*) > 0 THEN SUM(total_amount) / COUNT(*) ELSE 0 END,
    'byPaymentMethod', by_method,
    'note', 'لا يتضمن هامش الربح/تكلفة البضاعة لعدم توفر بيانات تكلفة الشراء في هذا النظام حالياً'
  ) INTO result
  FROM orders
  WHERE tenant_id = p_tenant_id AND is_test IS NOT TRUE AND status <> 'cancelled'
    AND order_date::date BETWEEN p_start AND p_end
    AND (p_branch_id IS NULL OR branch_id = p_branch_id);
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.assistant_get_revenue_report(uuid, date, date, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_get_revenue_report(uuid, date, date, uuid) TO service_role;

DROP FUNCTION IF EXISTS public.assistant_get_daily_closing(uuid, date);
CREATE OR REPLACE FUNCTION public.assistant_get_daily_closing(p_tenant_id uuid, p_date date, p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb; by_method jsonb; returns_total numeric;
BEGIN
  PERFORM public.app_assert_tenant_access(p_tenant_id);  -- SECURITY-02: a client may only reach its own shop
  SELECT COALESCE(jsonb_object_agg(payment_method, method_total), '{}'::jsonb) INTO by_method
  FROM (
    SELECT payment_method, SUM(total_amount) AS method_total
    FROM orders
    WHERE tenant_id = p_tenant_id AND is_test IS NOT TRUE AND status <> 'cancelled'
      AND order_date::date = p_date
      AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    GROUP BY payment_method
  ) m;

  SELECT COALESCE(SUM(refunded_amount), 0) INTO returns_total
  FROM sales_returns
  WHERE tenant_id = p_tenant_id AND returned_at::date = p_date
    AND (p_branch_id IS NULL
      OR EXISTS (SELECT 1 FROM orders o WHERE o.id = sales_returns.order_id AND o.branch_id = p_branch_id)
      OR (sales_returns.order_id IS NULL AND EXISTS (SELECT 1 FROM shifts s WHERE s.id = sales_returns.shift_id AND s.branch_id = p_branch_id)));

  SELECT jsonb_build_object(
    'totalSales', COALESCE(SUM(total_amount), 0),
    'totalRevenueCollected', COALESCE(SUM(paid_amount), 0),
    'invoiceCount', COUNT(*),
    'byPaymentMethod', by_method,
    'returnsTotal', returns_total
  ) INTO result
  FROM orders
  WHERE tenant_id = p_tenant_id AND is_test IS NOT TRUE AND status <> 'cancelled'
    AND order_date::date = p_date
    AND (p_branch_id IS NULL OR branch_id = p_branch_id);
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.assistant_get_daily_closing(uuid, date, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_get_daily_closing(uuid, date, uuid) TO service_role;
