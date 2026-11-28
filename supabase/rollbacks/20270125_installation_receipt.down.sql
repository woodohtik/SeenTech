-- Rollback of 20270125000004_installation_receipt.sql. An order sitting at
-- «تركيب» should be moved to «جاهز للتسليم» first.
DROP FUNCTION IF EXISTS public.record_delivery_receipt(uuid, text, text);
ALTER TABLE public.orders DROP COLUMN IF EXISTS delivery_signed_at;
ALTER TABLE public.orders DROP COLUMN IF EXISTS delivery_signed_by;
ALTER TABLE public.orders DROP COLUMN IF EXISTS delivery_signature;
DELETE FROM public.vertical_workflow_stages WHERE vertical_key = 'furniture' AND stage_key = 'installation';
UPDATE public.vertical_workflow_stages SET sort = 8 WHERE vertical_key = 'furniture' AND stage_key = 'delivered';
UPDATE public.vertical_workflow_stages SET sort = 9 WHERE vertical_key = 'furniture' AND stage_key = 'cancelled';
