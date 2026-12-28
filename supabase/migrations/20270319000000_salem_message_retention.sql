-- seen-salem-employee-task.md, phase 2 (founder question 8): Salem keeps one conversation per person that goes
-- on, like with anyone, and its messages stay 30 days. Until now the cleanup deleted only conversations untouched
-- for 30 days -- one that goes on would keep every message for ever. Now each message goes after 30 days, and a
-- conversation left with no messages goes with it. Redefined from supabase/schema/functions/cleanup_assistant_conversations.sql.
-- Rollback: supabase/rollbacks/20270319_salem_message_retention.down.sql

CREATE INDEX IF NOT EXISTS assistant_messages_created_idx ON public.assistant_messages (created_at);

-- cleanup_assistant_conversations()
CREATE OR REPLACE FUNCTION public.cleanup_assistant_conversations()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DELETE FROM public.assistant_conversations WHERE updated_at < now() - interval '30 days';
  DELETE FROM public.assistant_messages WHERE created_at < now() - interval '30 days';
  -- Left with no messages; not one being started this hour (its first message comes just after it).
  DELETE FROM public.assistant_conversations c
   WHERE c.created_at < now() - interval '1 hour'
     AND NOT EXISTS (SELECT 1 FROM public.assistant_messages m WHERE m.conversation_id = c.id);
$function$;
