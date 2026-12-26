-- seen-clothing-direction-task.md: Seen for all clothing shops, made to measure and ready-made.
--   * womens_tailoring opens for sign-up (readiness 'ready'), in the same release as the site's new text.
--     No shop's vertical changes. furniture stays active and coming_soon: shops already on it keep working,
--     and the sign-up screens stop offering it (in the app, not here).
--   * Salem's platform text (assistant_settings.system_prompt): clothing, made to measure and ready-made.
--     The column's default moves to it, and the platform row only while it still holds the old text word
--     for word (a text a super admin wrote stays).
--   No function changes. Undo: supabase/rollbacks/20270315_clothing_direction.down.sql
UPDATE public.verticals SET readiness = 'ready' WHERE key = 'womens_tailoring';

ALTER TABLE public.assistant_settings
  ALTER COLUMN system_prompt SET DEFAULT 'سين برنامج لإدارة محلات الملابس، تفصيل وجاهز (رجالي ونسائي). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.';

UPDATE public.assistant_settings
   SET system_prompt = 'سين برنامج لإدارة محلات الملابس، تفصيل وجاهز (رجالي ونسائي). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.',
       updated_at = now()
 WHERE system_prompt = 'سين برنامج لإدارة محلات التفصيل (رجالي ونسائي وستائر وتنجيد). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.';
