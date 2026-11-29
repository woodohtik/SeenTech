-- Rollback of 20270126000000_size_matrix.sql.
DROP TABLE IF EXISTS public.size_settings;
INSERT INTO public.vertical_field_schemas (vertical_key, applies_to, field_key, label_ar, label_en, label_ur, field_type, options, options_i18n, sort)
VALUES ('specialty_clothing', 'order_item', 'quantity', 'الكمية', 'Quantity', 'تعداد', 'number', NULL, NULL, 2),
       ('specialty_clothing', 'order_item', 'size_range', 'نطاق المقاسات', 'Size range', 'سائز کی رینج', 'text', NULL, NULL, 3)
ON CONFLICT (vertical_key, applies_to, field_key) DO NOTHING;
