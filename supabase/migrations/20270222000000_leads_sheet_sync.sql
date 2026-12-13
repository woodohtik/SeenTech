-- seen-leads-sheet-crm-task.md, phase 1: the requests from «احجز عرضاً» and
-- «سجل اهتمامك» reach the team's Google Sheet (the server sends them,
-- src/server/leadSinks/); public.leads stays the record.
--
--  * leads.synced_at: when the row as it is was last sent (NULL = to send).
--  * leads.sync_error: why the last send failed (no name, no phone).
--  * leads.sheet_row_key: the key the sheet matches on, the id itself.
--  * public.lead_sync_deletes: the id of every request deleted from leads (the
--    retention sweep or by hand), until the server has deleted it from the
--    sheet. No name, no phone. The server only (service_role).
--  * leads_set_updated_at now runs public.leads_set_updated_at_sync(): the
--    body of set_updated_at (supabase/schema/functions/set_updated_at.sql) for
--    a change, which now also clears synced_at so the change is sent; the
--    server writing synced_at / sync_error alone is not a change, and keeps
--    updated_at (the retention clock). set_updated_at itself is shared by
--    other tables and is not changed.
--
-- Adds only; nothing deleted. Rollback: supabase/rollbacks/20270222_leads_sheet_sync.down.sql
-- Test: supabase/tests/leads_sheet_sync_test.sql

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS synced_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS sync_error text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS sheet_row_key text GENERATED ALWAYS AS (id::text) STORED;
CREATE INDEX IF NOT EXISTS leads_unsynced_idx ON public.leads (created_at) WHERE synced_at IS NULL;

CREATE TABLE IF NOT EXISTS public.lead_sync_deletes (
  lead_id    uuid PRIMARY KEY,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lead_sync_deletes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lead_sync_deletes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.lead_sync_deletes TO service_role;

CREATE OR REPLACE FUNCTION public.leads_set_updated_at_sync()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- The server recording a send (synced_at, sync_error, nothing else) is not a change
    -- to the request. A writer that sets updated_at (saveLead on the same phone again,
    -- /admin/leads) is one, even with the same values.
    -- (sheet_row_key is generated: not filled in NEW yet in a BEFORE trigger.)
    IF (to_jsonb(NEW) - 'synced_at' - 'sync_error' - 'sheet_row_key')
       = (to_jsonb(OLD) - 'synced_at' - 'sync_error' - 'sheet_row_key') THEN
        NEW.updated_at := OLD.updated_at;
        RETURN NEW;
    END IF;
    NEW.updated_at := NOW();
    NEW.synced_at := NULL;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS leads_set_updated_at ON public.leads;
CREATE TRIGGER leads_set_updated_at BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.leads_set_updated_at_sync();

CREATE OR REPLACE FUNCTION public.leads_log_sync_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    INSERT INTO public.lead_sync_deletes (lead_id) VALUES (OLD.id)
    ON CONFLICT (lead_id) DO UPDATE SET deleted_at = EXCLUDED.deleted_at;
    RETURN OLD;
END;
$function$;
REVOKE ALL ON FUNCTION public.leads_log_sync_delete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS leads_sync_delete ON public.leads;
CREATE TRIGGER leads_sync_delete AFTER DELETE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.leads_log_sync_delete();
