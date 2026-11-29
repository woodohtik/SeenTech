-- Rollback of 20270126000001_design_approval.sql.
DROP TRIGGER IF EXISTS trg_orders_design_gate ON public.orders;
DROP FUNCTION IF EXISTS public.app_design_gate();
DROP FUNCTION IF EXISTS public.override_design_approval(uuid, text);
DROP FUNCTION IF EXISTS public.design_public_respond(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.design_public_view(uuid);
DROP FUNCTION IF EXISTS public.request_design_approval(uuid, jsonb);
DROP INDEX IF EXISTS public.orders_design_token_uq;
ALTER TABLE public.orders
  DROP COLUMN IF EXISTS design_override_reason, DROP COLUMN IF EXISTS design_override_at, DROP COLUMN IF EXISTS design_override_by,
  DROP COLUMN IF EXISTS design_note, DROP COLUMN IF EXISTS design_responded_at, DROP COLUMN IF EXISTS design_responded_name,
  DROP COLUMN IF EXISTS design_status, DROP COLUMN IF EXISTS design_images, DROP COLUMN IF EXISTS design_token;
