-- Rollback of 20270320000000_salem_nudges.sql (seen-salem-employee-task.md, phase 4).
-- The cleanup goes back to its snapshot from 20270319000000; the facts function, the switch, Salem's own
-- tables go. This deletes Salem's sent messages and the reminders waiting (they exist nowhere else).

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

DROP FUNCTION IF EXISTS public.salem_shop_facts(uuid, uuid);
ALTER TABLE public.assistant_settings DROP COLUMN IF EXISTS nudges_enabled;
DROP TABLE IF EXISTS public.salem_nudge_prefs;
DROP TABLE IF EXISTS public.salem_reminders;
DROP TABLE IF EXISTS public.salem_nudges;
