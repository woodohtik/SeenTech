-- seen-open-verticals-task.md, wave 1 (women's tailoring item 2): the women's
-- garments and the options that belong to each.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/womens_garment_fields_test.sql
BEGIN;
SELECT plan(4);
SELECT ok((SELECT options ? 'فستان سهرة' FROM public.vertical_field_schemas WHERE vertical_key = 'womens_tailoring' AND applies_to = 'order_item' AND field_key = 'garment_type'),
  'an evening dress is a garment');
SELECT is((SELECT show_for_garments FROM public.vertical_field_schemas WHERE vertical_key = 'womens_tailoring' AND field_key = 'abaya_style'), ARRAY['عباية'],
  'the abaya style is for an abaya only');
SELECT ok((SELECT options ? 'فراشة' FROM public.vertical_field_schemas WHERE vertical_key = 'womens_tailoring' AND field_key = 'sleeve_style'),
  'a butterfly sleeve is offered');
SELECT is((SELECT count(*) FROM public.vertical_field_schemas WHERE vertical_key = 'mens_tailoring' AND show_for_garments IS NOT NULL), 0::bigint,
  'the men''s tailoring fields are unchanged (all for every garment)');
SELECT * FROM finish();
ROLLBACK;
