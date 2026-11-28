-- seen-open-verticals-task.md, wave 2 (items 1-2): the vertical is «أثاث
-- وتنجيد وستائر»; its pieces, each piece's own fields, and a reference
-- fabric figure per piece the shop can change.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/furniture_pieces_test.sql
BEGIN;
SELECT plan(7);
SELECT is((SELECT name_ar FROM public.verticals WHERE key = 'furniture'), 'أثاث وتنجيد وستائر', 'the vertical''s new name');
SELECT ok((SELECT options ? 'كنب زاوية' AND options ? 'مفرش' AND options ? 'ستارة' FROM public.vertical_field_schemas
            WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'piece_type'), 'the pieces include a corner sofa, a cover and a curtain');
SELECT ok(NOT ((SELECT show_for_garments FROM public.vertical_field_schemas WHERE vertical_key = 'furniture' AND field_key = 'foam_density') @> ARRAY['ستارة']),
  'a curtain has no foam density');
SELECT ok((SELECT show_for_garments FROM public.vertical_field_schemas WHERE vertical_key = 'furniture' AND field_key = 'wood_type') @> ARRAY['كنب', 'طاولة'],
  'wood for a sofa and a table');
SELECT ok((SELECT meters FROM public.vertical_piece_defaults WHERE vertical_key = 'furniture' AND piece_type = 'كنب') BETWEEN 13.7 AND 20.2,
  'a sofa''s reference fabric is 15-22 yards');
SELECT is((SELECT count(*) FROM public.vertical_piece_defaults WHERE vertical_key = 'furniture' AND piece_type = 'ستارة'), 0::bigint,
  'a curtain has none: its calculator works it out');
SET LOCAL ROLE authenticated;
SELECT ok((SELECT count(*) FROM public.vertical_piece_defaults) > 0, 'anyone signed in reads the reference figures');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
