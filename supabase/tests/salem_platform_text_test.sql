-- seen-assistant-salem-chat-task.md, phase 3: the platform's text (assistant_settings.system_prompt).
--   * the column's default is Salem's new text, in the dialect;
--   * the row that still had the old formal default has the new one; a text a super admin wrote stays.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/salem_platform_text_test.sql
BEGIN;
SELECT plan(3);

SELECT is(
  (SELECT column_default FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'assistant_settings' AND column_name = 'system_prompt'),
  -- Since seen-clothing-direction-task.md (20270315000000): the clothing text.
  '''سين برنامج لإدارة محلات الملابس، تفصيل وجاهز (رجالي ونسائي). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.''::text',
  'system_prompt: the new default'
);
SELECT is(
  (SELECT count(*)::int FROM public.assistant_settings WHERE system_prompt IN (
    'أنت مساعد سين الذكي، نظام نقاط بيع لمحلات الخياطة. مهمتك مساعدة صاحب المحل أو الكاشير بأسلوب ودود ومهني، الإجابة باختصار، وتوجيههم لكيفية إنشاء فواتير أو جرد المخزون.',
    'أنت مساعد سين الذكي، نظام نقاط بيع لإدارة المحلات التجارية. مهمتك مساعدة صاحب المحل أو الكاشير بأسلوب ودود ومهني، الإجابة باختصار، وتوجيههم لكيفية إنشاء فواتير أو جرد المخزون.')),
  0,
  'no row keeps an old formal default'
);
SELECT ok(
  (SELECT count(*) FROM public.assistant_settings WHERE id = 'global') = 1,
  'the platform row is still there'
);

SELECT * FROM finish();
ROLLBACK;
