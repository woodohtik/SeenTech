-- Rollback of 20270319000000_salem_message_retention.sql (seen-salem-employee-task.md, phase 2).
-- The cleanup goes back to deleting only conversations untouched for 30 days (its snapshot before the
-- migration), and the index goes. Deletes nothing.

-- cleanup_assistant_conversations()
CREATE OR REPLACE FUNCTION public.cleanup_assistant_conversations()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DELETE FROM public.assistant_conversations WHERE updated_at < now() - interval '30 days';
$function$;

DROP INDEX IF EXISTS public.assistant_messages_created_idx;
