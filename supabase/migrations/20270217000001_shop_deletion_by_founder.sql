-- seen-legal-final-decisions-2026-12-07.md, phase 2 item 2 (decisions 10 and 11):
-- «يُقفل الحساب، وتبقى البيانات 90 يوماً تستطيع خلالها تصديرها أو تجديد الاشتراك.
-- بعدها نحذفها حذفاً نهائياً خلال 30 يوماً» -- and the founder's rule for this task:
-- the final deletion of a shop's data is NEVER automatic.
--
--   1. trial_lock_sweep(): a shop that is locked keeps its data 90 days
--      (purge_at = the lock + 90 days; it was + 30). Redefined from
--      supabase/schema/functions/trial_lock_sweep.sql; the only change is the
--      number of days. src/legal/shopRetention.ts holds the same numbers.
--   2. The shops locked today get the same 90 days from their lock.
--   3. trial_purge_sweep() and its nightly job are gone: nothing in the database
--      deletes a shop's data by itself any more. It used to delete a locked
--      trial shop's orders, customers, stock, staff and branches 30 days after
--      the lock.
--   4. admin_shops_due_deletion(): «محلات مستحقة الحذف» for the platform admin --
--      every locked shop with the day its 90 days end and the day its deletion
--      is due by (30 days later). The founder deletes each one himself with the
--      trash bin that is already there (trash_tenant, an export, then
--      permanently_delete_tenant with the shop's name typed).
--   5. Seen's own financial records outlive the shop: before a shop's row goes,
--      permanently_delete_tenant() copies its subscription requests (with the
--      transfer proof's address) and its subscription receipts to
--      subscription_record_archive, kept ten years. They used to go with the
--      shop (ON DELETE CASCADE). Redefined from
--      supabase/schema/functions/permanently_delete_tenant.sql; nothing is
--      removed from it, the two INSERTs are added.
--
-- Test: supabase/tests/shop_deletion_by_founder_test.sql
-- Rollback: supabase/rollbacks/20270217_shop_deletion_by_founder.down.sql

-- 1 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trial_lock_sweep()
 RETURNS void
 LANGUAGE sql
AS $function$
  UPDATE tenants SET subscription_status='locked', locked_at=now(), purge_at=now() + interval '90 days'
  WHERE (subscription_status = 'trial' AND trial_ends_at IS NOT NULL AND trial_ends_at < now())
     OR (subscription_status = 'active' AND subscription_end_date IS NOT NULL AND subscription_end_date + interval '3 days' < now());
$function$;

-- 2 ---------------------------------------------------------------------------
UPDATE public.tenants
   SET purge_at = locked_at + interval '90 days'
 WHERE subscription_status = 'locked' AND locked_at IS NOT NULL AND purge_at IS NOT NULL;

-- 3 ---------------------------------------------------------------------------
DO $outer$
BEGIN
  -- Two steps: a database without pg_cron (the CI's) has no cron.job to ask.
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'seen_trial_purge') THEN
      PERFORM cron.unschedule('seen_trial_purge');
    END IF;
  END IF;
END $outer$;
DROP FUNCTION IF EXISTS public.trial_purge_sweep();

-- 4 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_shops_due_deletion()
RETURNS TABLE (
  tenant_id            uuid,
  name                 text,
  owner_email          text,
  subscription_status  text,
  was_trial            boolean,
  locked_at            timestamptz,
  data_kept_until      timestamptz,
  delete_by            timestamptz,
  is_due               boolean,
  days_to_deadline     integer,
  pending_request      boolean,
  trashed_at           timestamptz,
  exported_after_trash boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.app_is_super_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT t.id, t.name::text, t.owner_email::text, t.subscription_status::text, COALESCE(t.is_trial, false),
         t.locked_at, t.purge_at, t.purge_at + interval '30 days',
         t.purge_at < now(),
         ceil(extract(epoch FROM (t.purge_at + interval '30 days' - now())) / 86400.0)::integer,
         EXISTS (SELECT 1 FROM public.subscription_requests sr WHERE sr.tenant_id = t.id AND sr.status = 'pending'),
         t.trashed_at,
         t.trashed_at IS NOT NULL AND EXISTS (SELECT 1 FROM public.tenant_data_exports e WHERE e.tenant_id = t.id AND e.created_at >= t.trashed_at)
    FROM public.tenants t
   WHERE t.subscription_status::text IN ('locked', 'purge_pending')
     AND t.purge_at IS NOT NULL
   ORDER BY t.purge_at;
END $$;
REVOKE ALL ON FUNCTION public.admin_shops_due_deletion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_shops_due_deletion() TO authenticated;

-- 5 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_record_archive (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid        NOT NULL,
  tenant_name  text,
  kind         text        NOT NULL CHECK (kind IN ('request', 'receipt')),
  record_id    uuid        NOT NULL,
  recorded_at  timestamptz,
  record       jsonb       NOT NULL,
  retain_until date        NOT NULL,
  archived_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, record_id)
);
CREATE INDEX IF NOT EXISTS idx_subscription_record_archive_tenant ON public.subscription_record_archive (tenant_id);
ALTER TABLE public.subscription_record_archive ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS subscription_record_archive_read ON public.subscription_record_archive;
CREATE POLICY subscription_record_archive_read ON public.subscription_record_archive FOR SELECT TO authenticated
  USING (public.app_is_super_admin());
REVOKE ALL ON public.subscription_record_archive FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.subscription_record_archive TO authenticated;

CREATE OR REPLACE FUNCTION public.permanently_delete_tenant(p_tenant_id uuid, p_confirm_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_name       TEXT;
  v_trashed_at TIMESTAMPTZ;
BEGIN
  IF NOT public.app_is_super_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT name, trashed_at INTO v_name, v_trashed_at FROM public.tenants WHERE id = p_tenant_id;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'التاجر غير موجود' USING ERRCODE = '42501';
  END IF;
  IF v_trashed_at IS NULL THEN
    RAISE EXCEPTION 'يجب نقل التاجر لسلة المهملات أولاً قبل الحذف النهائي' USING ERRCODE = '22023';
  END IF;
  IF v_name IS DISTINCT FROM p_confirm_name THEN
    RAISE EXCEPTION 'الاسم المُدخل لا يطابق اسم التاجر' USING ERRCODE = '22023';
  END IF;
  -- P5 (PLATFORM-08): an export taken after the shop went to the trash, first.
  IF NOT EXISTS (SELECT 1 FROM public.tenant_data_exports e WHERE e.tenant_id = p_tenant_id AND e.created_at >= v_trashed_at) THEN
    RAISE EXCEPTION 'صدّر بيانات المحل أولاً: يلزم تصدير بعد نقله إلى سلة المهملات' USING ERRCODE = '22023';
  END IF;
  -- ...and its tax documents are kept, apart from the shop, for the legal period.
  INSERT INTO public.tax_document_archive (tenant_id, tenant_name, kind, document_id, issued_at, document, retain_until)
  SELECT p_tenant_id, v_name, 'invoice', ti.id, ti.created_at, to_jsonb(ti), (ti.created_at + interval '6 years')::date
    FROM public.tax_invoices ti WHERE ti.tenant_id = p_tenant_id
  ON CONFLICT (kind, document_id) DO NOTHING;
  INSERT INTO public.tax_document_archive (tenant_id, tenant_name, kind, document_id, issued_at, document, retain_until)
  SELECT p_tenant_id, v_name, 'credit_note', sr.id, sr.created_at,
         to_jsonb(sr) || jsonb_build_object('items', COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM public.sales_return_items i WHERE i.return_id = sr.id), '[]'::jsonb)),
         (sr.created_at + interval '6 years')::date
    FROM public.sales_returns sr WHERE sr.tenant_id = p_tenant_id
  ON CONFLICT (kind, document_id) DO NOTHING;
  -- Seen's own financial records (decision 11 of 7 December 2026): the shop's
  -- subscription requests, with the transfer proof's address, and its
  -- subscription receipts are kept ten years, apart from the shop.
  INSERT INTO public.subscription_record_archive (tenant_id, tenant_name, kind, record_id, recorded_at, record, retain_until)
  SELECT p_tenant_id, v_name, 'request', q.id, q.created_at, to_jsonb(q), (q.created_at + interval '10 years')::date
    FROM public.subscription_requests q WHERE q.tenant_id = p_tenant_id
  ON CONFLICT (kind, record_id) DO NOTHING;
  INSERT INTO public.subscription_record_archive (tenant_id, tenant_name, kind, record_id, recorded_at, record, retain_until)
  SELECT p_tenant_id, v_name, 'receipt', p.id, p.created_at, to_jsonb(p), (p.created_at + interval '10 years')::date
    FROM public.saas_subscription_payments p WHERE p.tenant_id = p_tenant_id
  ON CONFLICT (kind, record_id) DO NOTHING;
  -- P6 (PLATFORM-09): logged here, before the row goes -- the browser's own
  -- log line pointed at the deleted shop and was refused by its foreign key.
  PERFORM public.saas_log_admin_action('permanently_delete_tenant', format('tenant %s (%s), trashed %s, tax documents archived: %s',
    p_tenant_id, v_name, v_trashed_at, (SELECT count(*) FROM public.tax_document_archive WHERE tenant_id = p_tenant_id)));
  -- S-41: rows in tables without a cascading key to tenants go with it
  -- (children first). Kept: the tax archive and the export record, which
  -- must outlive the shop, and sales leads, which are the platform's.
  DELETE FROM public.adjustment_items WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.inventory_adjustments WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.uom_conversion_logs WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.item_uom_conversions WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.fabric_uoms WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.stock_operations WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.sales_notifications WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.assistant_tool_calls WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.assistant_usage_daily WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.tailor_requests WHERE tenant_id::text = p_tenant_id::text;
  DELETE FROM public.tenants WHERE id = p_tenant_id;
END $function$;
