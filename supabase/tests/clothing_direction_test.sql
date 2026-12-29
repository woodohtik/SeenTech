-- seen-clothing-direction-task.md: Seen for all clothing shops.
--   * womens_tailoring opens for sign-up (ready); the others keep their readiness, and furniture stays
--     an active activity (shops on it and the super admin still read it).
--   * Salem's platform text: clothing, made to measure and ready-made (men's and women's); the row moves
--     to it only while it still holds the old text word for word.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/clothing_direction_test.sql
BEGIN;
SELECT plan(7);

SELECT is((SELECT readiness FROM public.verticals WHERE key = 'womens_tailoring'), 'ready', 'womens_tailoring is open for sign-up');
SELECT is((SELECT readiness FROM public.verticals WHERE key = 'mens_tailoring'), 'ready', 'mens_tailoring stays open');
SELECT is((SELECT readiness FROM public.verticals WHERE key = 'furniture'), 'coming_soon', 'furniture is not opened');
SELECT ok((SELECT is_active FROM public.verticals WHERE key = 'furniture'), 'furniture stays an active activity, for the shops on it');

SELECT is(
  (SELECT column_default FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'assistant_settings' AND column_name = 'system_prompt'),
  '''سين برنامج لإدارة محلات الملابس، تفصيل وجاهز (رجالي ونسائي). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.''::text',
  'system_prompt: the clothing text is the default'
);
SELECT is(
  (SELECT count(*)::int FROM public.assistant_settings
    WHERE system_prompt = 'سين برنامج لإدارة محلات التفصيل (رجالي ونسائي وستائر وتنجيد). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.'),
  0,
  'no row keeps the text with curtains and upholstery'
);
SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.assistant_settings WHERE system_prompt ~ 'ستائر|تنجيد'
              AND system_prompt LIKE 'سين برنامج لإدارة محلات التفصيل%'),
  'the old default is gone from the platform row'
);

SELECT * FROM finish();
ROLLBACK;
