-- seen-full-live-audit-2026-12-02-task.md, H1 (ح1): a shop registered for VAT
-- could not finish its setup.
--
-- tenants_tax_settings_sync copied the settings document into
-- tenants.legacy_id "for older app versions". legacy_id is UNIQUE
-- (tenants_legacy_id_key), so two shops with the same document collided:
--   * the setup screen turns the two columns on -> the function built
--     {"enabled": true, "vatRate": 15} for every shop -> the second shop's
--     update failed, and it stayed locked in the setup screen;
--   * two shops saving the same document from the settings page: the same.
--
-- The document lives in tenants.tax_settings only. legacy_id is the old id.
-- Nothing reads the document from legacy_id when tax_settings has it
-- (tenant_tax_rules, src/server/routes/tenant.ts, the client's fetch layer:
-- all take tax_settings first).
--
-- The function is redefined from supabase/schema/functions/tenants_tax_settings_sync.sql.
-- Lines removed, and why:
--   * "NEW.legacy_id := ... NEW.tax_settings::text" (and v_from_settings,
--     which only chose whether to do it): the fault itself.
--   * on a change of legacy_id to something that is not a document (a real
--     old id, or NULL) tax_settings was set to NULL: an id is not settings,
--     and clearing the column below would have wiped every shop's settings.
-- Added: a document that an older app version writes into legacy_id is read
-- into tax_settings (as before) and then not kept in legacy_id.
-- Rollback: supabase/rollbacks/20270202_legacy_id_not_a_document.down.sql

CREATE OR REPLACE FUNCTION public.tenants_tax_settings_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tax_settings IS NULL THEN
      NEW.tax_settings := public.tax_settings_from_legacy(NEW.legacy_id);
    END IF;
  ELSIF NEW.tax_settings IS DISTINCT FROM OLD.tax_settings THEN
    NULL; -- the document itself changed: the columns follow, below
  ELSIF NEW.legacy_id IS DISTINCT FROM OLD.legacy_id THEN
    -- Only a document (written by an older app version) is settings; a real
    -- old id, or clearing the column, leaves the settings alone.
    IF NEW.legacy_id IS NULL OR NEW.legacy_id NOT LIKE '{%' THEN
      RETURN NEW;
    END IF;
    NEW.tax_settings := COALESCE(public.tax_settings_from_legacy(NEW.legacy_id), NEW.tax_settings);
  ELSIF NEW.is_tax_enabled IS DISTINCT FROM OLD.is_tax_enabled
     OR NEW.default_tax_rate IS DISTINCT FROM OLD.default_tax_rate THEN
    -- P6 (MONEY-18): the two columns changed on their own -- write them into
    -- tax_settings, so the sale (columns) and tailoring (tenant_tax_rules,
    -- from tax_settings) keep one answer.
    NEW.tax_settings := COALESCE(CASE WHEN jsonb_typeof(NEW.tax_settings) = 'object' THEN NEW.tax_settings END, '{}'::jsonb)
      || jsonb_build_object('enabled', COALESCE(NEW.is_tax_enabled, false),
                            'vatRate', COALESCE(NEW.default_tax_rate, 15));
  ELSE
    RETURN NEW;
  END IF;

  -- legacy_id never keeps a settings document: it is UNIQUE, and two shops
  -- with the same settings are not a conflict. (A text that starts like a
  -- document but could not be read stays: nothing took it.)
  IF NEW.legacy_id LIKE '{%' AND NEW.tax_settings IS NOT NULL THEN
    NEW.legacy_id := NULL;
  END IF;

  IF jsonb_typeof(NEW.tax_settings) = 'object' THEN
    NEW.is_tax_enabled := COALESCE(
      (NEW.tax_settings->>'enabled')::boolean,
      COALESCE(btrim(NEW.vat_number), '') <> '' OR COALESCE(NEW.tax_settings->>'trn', '') <> ''
    );
    NEW.default_tax_rate := COALESCE(NULLIF(NULLIF(NEW.tax_settings->>'vatRate', '')::numeric, 0), 15);
  END IF;
  RETURN NEW;
END;
$function$;

-- The cleanup, with its own backup: every legacy_id that holds a document is
-- kept here first (the rollback puts them back). Closed to the app.
CREATE TABLE IF NOT EXISTS public.tenants_legacy_id_backup (
  tenant_id uuid PRIMARY KEY,
  legacy_id text NOT NULL,
  saved_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tenants_legacy_id_backup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants_legacy_id_backup FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenants_legacy_id_backup FROM PUBLIC, anon, authenticated;

INSERT INTO public.tenants_legacy_id_backup (tenant_id, legacy_id)
SELECT id, legacy_id FROM public.tenants WHERE legacy_id LIKE '{%'
ON CONFLICT (tenant_id) DO NOTHING;

-- 1. A document that only legacy_id has: tax_settings takes it (the function
--    then clears legacy_id).
UPDATE public.tenants
   SET tax_settings = public.tax_settings_from_legacy(legacy_id)
 WHERE legacy_id LIKE '{%'
   AND tax_settings IS NULL
   AND public.tax_settings_from_legacy(legacy_id) IS NOT NULL;

-- 2. The copies: tax_settings already has the document.
UPDATE public.tenants
   SET legacy_id = NULL
 WHERE legacy_id LIKE '{%'
   AND tax_settings IS NOT NULL;
