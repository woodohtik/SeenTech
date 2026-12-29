-- Rollback of 20270324000000_assistant_unanswered.sql (seen-assistant-admin-task.md, phase 4).
-- The unanswered questions, their topics and the taught answers go, with the functions and the 90-day job.
-- Salem keeps answering as before; the server treats a failed record as nothing to keep.
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'seen_assistant_unanswered_cleanup') THEN
    PERFORM cron.unschedule('seen_assistant_unanswered_cleanup');
  END IF;
END $outer$;
DROP FUNCTION IF EXISTS public.cleanup_assistant_unanswered();
DROP FUNCTION IF EXISTS public.assistant_unanswered_list();
DROP FUNCTION IF EXISTS public.assistant_save_answer(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.assistant_merge_topics(uuid, uuid);
DROP FUNCTION IF EXISTS public.assistant_record_unanswered(jsonb);
DROP TABLE IF EXISTS public.assistant_answers;
DROP FUNCTION IF EXISTS public.assistant_answers_cap();
DROP TABLE IF EXISTS public.assistant_unanswered;
DROP TABLE IF EXISTS public.assistant_unanswered_topics;
DROP FUNCTION IF EXISTS public.assistant_topic_key(text);
DROP FUNCTION IF EXISTS public.assistant_mask(text);
