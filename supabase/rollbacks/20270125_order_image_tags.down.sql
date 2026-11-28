-- Rollback of 20270125000003_order_image_tags.sql.
DELETE FROM public.vertical_field_schemas WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'condition_on_receipt';
DROP FUNCTION IF EXISTS public.set_order_image_tags(uuid, jsonb);
ALTER TABLE public.orders DROP COLUMN IF EXISTS image_tags;
