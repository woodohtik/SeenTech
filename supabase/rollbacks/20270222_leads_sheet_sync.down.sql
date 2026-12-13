-- Rollback of 20270222000000_leads_sheet_sync.sql (seen-leads-sheet-crm-task.md).
-- Put the leads trigger back on the shared set_updated_at, drop the delete log
-- and the sync columns. Only sync bookkeeping is lost (when a row was sent, the
-- ids waiting to be deleted from the sheet): no request is touched. Rows the
-- log still held must then be deleted from the sheet by hand.
DROP TRIGGER IF EXISTS leads_sync_delete ON public.leads;
DROP FUNCTION IF EXISTS public.leads_log_sync_delete();

DROP TRIGGER IF EXISTS leads_set_updated_at ON public.leads;
CREATE TRIGGER leads_set_updated_at BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP FUNCTION IF EXISTS public.leads_set_updated_at_sync();

DROP TABLE IF EXISTS public.lead_sync_deletes;
DROP INDEX IF EXISTS public.leads_unsynced_idx;
ALTER TABLE public.leads DROP COLUMN IF EXISTS sheet_row_key;
ALTER TABLE public.leads DROP COLUMN IF EXISTS sync_error;
ALTER TABLE public.leads DROP COLUMN IF EXISTS synced_at;
