-- Rollback of supabase/migrations/20270217000001_shop_deletion_by_founder.sql
-- (seen-legal-final-decisions-2026-12-07.md, phase 2 item 2).
--
-- READ BEFORE RUNNING: this brings back the nightly job that deletes a locked
-- trial shop's orders, customers, stock, staff and branches 30 days after the
-- lock, and gives every locked shop 30 days from its lock again -- a shop
-- locked more than 30 days ago loses that data on the next night's run.
-- The archive of subscription records is NOT dropped: it holds Seen's financial
-- records of shops that are already deleted.

DROP FUNCTION IF EXISTS public.admin_shops_due_deletion();

CREATE OR REPLACE FUNCTION public.trial_lock_sweep()
 RETURNS void
 LANGUAGE sql
AS $function$
  UPDATE tenants SET subscription_status='locked', locked_at=now(), purge_at=now() + interval '30 days'
  WHERE (subscription_status = 'trial' AND trial_ends_at IS NOT NULL AND trial_ends_at < now())
     OR (subscription_status = 'active' AND subscription_end_date IS NOT NULL AND subscription_end_date + interval '3 days' < now());
$function$;

UPDATE public.tenants
   SET purge_at = locked_at + interval '30 days'
 WHERE subscription_status = 'locked' AND locked_at IS NOT NULL AND purge_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.trial_purge_sweep()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM tenants
           WHERE subscription_status = 'locked' AND is_trial = true
             AND purge_at IS NOT NULL AND purge_at < now()
             -- P5 (PLATFORM-03): a shop that sent a payment proof waits for
             -- the review; it is never purged while the request is pending.
             AND NOT EXISTS (SELECT 1 FROM public.subscription_requests sr
                              WHERE sr.tenant_id = tenants.id AND sr.status = 'pending')
             -- P5 (PLATFORM-03, PLATFORM-08): a shop with financial records
             -- (shifts, tax invoices, returns) is never purged automatically:
             -- the records are kept, and the founder deletes such a shop by
             -- hand through the trash bin, after its export.
             AND NOT EXISTS (SELECT 1 FROM public.shifts x WHERE x.tenant_id = tenants.id)
             AND NOT EXISTS (SELECT 1 FROM public.tax_invoices x WHERE x.tenant_id = tenants.id)
             AND NOT EXISTS (SELECT 1 FROM public.sales_returns x WHERE x.tenant_id = tenants.id)
  LOOP
    -- One shop at a time: a failure is logged and the sweep goes on (it used
    -- to abort the whole sweep, so no shop was ever purged).
    BEGIN
      DELETE FROM orders            WHERE tenant_id = r.id;
      DELETE FROM customers         WHERE tenant_id = r.id;
      DELETE FROM inventory_items   WHERE tenant_id = r.id;
      DELETE FROM staff             WHERE tenant_id = r.id;
      DELETE FROM branches          WHERE tenant_id = r.id;
      UPDATE tenants SET subscription_status='purge_pending', is_trial=false WHERE id = r.id;
      UPDATE leads SET status='lost' WHERE tenant_id = r.id AND status NOT IN ('paid');
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.saas_security_logs (user_id, action, details, occurred_at)
      VALUES ('system', 'trial_purge_failed', format('tenant %s: %s (%s)', r.id, SQLERRM, SQLSTATE), now());
    END;
  END LOOP;
END; $function$;
REVOKE ALL ON FUNCTION public.trial_purge_sweep() FROM PUBLIC, anon, authenticated;

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('seen_trial_purge', '0 3 * * *', $cron$SELECT trial_purge_sweep();$cron$);
  END IF;
END $outer$;

-- permanently_delete_tenant() keeps copying the subscription records to the
-- archive: going back to losing them with the shop is not a rollback anyone
-- wants. To go back all the way, redefine it from the snapshot of the commit
-- before this migration.
