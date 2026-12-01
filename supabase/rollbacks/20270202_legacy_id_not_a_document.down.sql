-- Rollback of 20270202000000_legacy_id_not_a_document.sql
-- Puts back the function that copies the settings document into legacy_id
-- (the fault of H1: two shops with the same document collide on
-- tenants_legacy_id_key) and the old values of legacy_id from the backup.
-- The values are restored with the trigger off, so nothing else is touched;
-- a value that would now collide with another shop's is skipped.
CREATE OR REPLACE FUNCTION public.tenants_tax_settings_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_from_settings boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_from_settings := NEW.tax_settings IS NOT NULL;
    IF NOT v_from_settings THEN
      NEW.tax_settings := public.tax_settings_from_legacy(NEW.legacy_id);
    END IF;
  ELSIF NEW.tax_settings IS DISTINCT FROM OLD.tax_settings THEN
    v_from_settings := true;
  ELSIF NEW.legacy_id IS DISTINCT FROM OLD.legacy_id THEN
    v_from_settings := false;
    NEW.tax_settings := public.tax_settings_from_legacy(NEW.legacy_id);
  ELSIF NEW.is_tax_enabled IS DISTINCT FROM OLD.is_tax_enabled
     OR NEW.default_tax_rate IS DISTINCT FROM OLD.default_tax_rate THEN
    -- P6 (MONEY-18): the two columns changed on their own -- write them into
    -- tax_settings, so the sale (columns) and tailoring (tenant_tax_rules,
    -- from tax_settings) keep one answer.
    v_from_settings := true;
    NEW.tax_settings := COALESCE(CASE WHEN jsonb_typeof(NEW.tax_settings) = 'object' THEN NEW.tax_settings END, '{}'::jsonb)
      || jsonb_build_object('enabled', COALESCE(NEW.is_tax_enabled, false),
                            'vatRate', COALESCE(NEW.default_tax_rate, 15));
  ELSE
    RETURN NEW;
  END IF;

  IF v_from_settings THEN
    -- legacy_id holds the settings document (or nothing); a real non-JSON
    -- legacy id is left alone.
    IF NEW.legacy_id IS NULL OR NEW.legacy_id LIKE '{%' THEN
      NEW.legacy_id := CASE WHEN NEW.tax_settings IS NULL THEN NULL ELSE NEW.tax_settings::text END;
    END IF;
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

ALTER TABLE public.tenants DISABLE TRIGGER tenants_tax_settings_sync;
UPDATE public.tenants t
   SET legacy_id = b.legacy_id
  FROM public.tenants_legacy_id_backup b
 WHERE b.tenant_id = t.id
   AND t.legacy_id IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.tenants o WHERE o.legacy_id = b.legacy_id)
   AND NOT EXISTS (SELECT 1 FROM public.tenants_legacy_id_backup b2
                    WHERE b2.legacy_id = b.legacy_id AND b2.tenant_id < b.tenant_id);
ALTER TABLE public.tenants ENABLE TRIGGER tenants_tax_settings_sync;
DROP TABLE IF EXISTS public.tenants_legacy_id_backup;
