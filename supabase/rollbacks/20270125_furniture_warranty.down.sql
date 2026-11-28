-- Rollback of 20270125000002_furniture_warranty.sql.
DELETE FROM public.vertical_field_schemas WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'warranty_months';
