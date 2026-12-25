-- Undo 20270311000000_salem_platform_text.sql (seen-assistant-salem-chat-task.md): the column's old default
-- only. The platform row keeps the new text -- which row held the old one is not known any more, and the
-- text is the super admin's to change from the settings page.
ALTER TABLE public.assistant_settings
  ALTER COLUMN system_prompt SET DEFAULT 'أنت مساعد سين الذكي، نظام نقاط بيع لمحلات الخياطة. مهمتك مساعدة صاحب المحل أو الكاشير بأسلوب ودود ومهني، الإجابة باختصار، وتوجيههم لكيفية إنشاء فواتير أو جرد المخزون.';
