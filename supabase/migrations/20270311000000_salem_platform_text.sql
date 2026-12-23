-- seen-assistant-salem-chat-task.md, phase 3: the platform's text for Salem (assistant_settings.system_prompt).
--   * The column's default becomes the new text, in the dialect.
--   * The platform row moves to it only while it still holds one of the two old formal defaults
--     (the database's, and the one the settings page used to restore). A text a super admin wrote
--     themselves is left as it is: the settings page warns when it is in formal Arabic.
--   No function changes. Undo: supabase/rollbacks/20270311_salem_platform_text.down.sql
ALTER TABLE public.assistant_settings
  ALTER COLUMN system_prompt SET DEFAULT 'سين برنامج لإدارة محلات التفصيل (رجالي ونسائي وستائر وتنجيد). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.';

UPDATE public.assistant_settings
   SET system_prompt = 'سين برنامج لإدارة محلات التفصيل (رجالي ونسائي وستائر وتنجيد). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.',
       updated_at = now()
 WHERE system_prompt IN (
   'أنت مساعد سين الذكي، نظام نقاط بيع لمحلات الخياطة. مهمتك مساعدة صاحب المحل أو الكاشير بأسلوب ودود ومهني، الإجابة باختصار، وتوجيههم لكيفية إنشاء فواتير أو جرد المخزون.',
   'أنت مساعد سين الذكي، نظام نقاط بيع لإدارة المحلات التجارية. مهمتك مساعدة صاحب المحل أو الكاشير بأسلوب ودود ومهني، الإجابة باختصار، وتوجيههم لكيفية إنشاء فواتير أو جرد المخزون.'
 );
