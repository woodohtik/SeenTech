-- Rollback of 20270127000000_vertical_starter.sql. (Items a shop already added stay its own.)
DROP FUNCTION IF EXISTS public.apply_vertical_starter();
DROP TABLE IF EXISTS public.vertical_starter_components;
DROP TABLE IF EXISTS public.vertical_starter_items;
