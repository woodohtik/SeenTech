-- seen-salem-employee-task.md, phase 4: Salem writes first.
--
-- salem_nudges      what he sent each employee: once per (employee, topic key), so two open tabs never
--                   get the same message twice; read and clicked for the platform's counts.
-- salem_reminders   «ذكرني أكلم أبو فهد الساعة 5»: his own, at most 20 waiting (checked by the server).
-- salem_nudge_prefs the employee's «يراسلني من نفسه» (on unless turned off) and today's rounds (4 at most).
-- assistant_settings.nudges_enabled   the platform's switch.
-- salem_shop_facts  the shop's facts for the messages, in one call, by Riyadh's day; test orders not counted.
--
-- Every table is the server's alone: RLS on, no policy, no grant -- like the assistant's own tables.

CREATE TABLE IF NOT EXISTS public.salem_nudges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  kind text NOT NULL,
  dedup_key text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  clicked_at timestamptz,
  CONSTRAINT salem_nudges_once UNIQUE (tenant_id, staff_id, dedup_key)
);
CREATE INDEX IF NOT EXISTS salem_nudges_created_idx ON public.salem_nudges (created_at);
ALTER TABLE public.salem_nudges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.salem_nudges FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.salem_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 200),
  due_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  cancelled_at timestamptz
);
CREATE INDEX IF NOT EXISTS salem_reminders_waiting_idx ON public.salem_reminders (tenant_id, staff_id, due_at)
  WHERE delivered_at IS NULL AND cancelled_at IS NULL;
ALTER TABLE public.salem_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.salem_reminders FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.salem_nudge_prefs (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  round_day date,
  rounds integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, staff_id)
);
ALTER TABLE public.salem_nudge_prefs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.salem_nudge_prefs FROM anon, authenticated;

ALTER TABLE public.assistant_settings ADD COLUMN IF NOT EXISTS nudges_enabled boolean NOT NULL DEFAULT true;

-- The shop's facts for Salem's messages. Lists hold at most 5 (the count is whole); p_branch_id keeps a branch
-- manager to their branch, as the chat's tools do.
CREATE OR REPLACE FUNCTION public.salem_shop_facts(p_tenant_id uuid, p_branch_id uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH d AS (SELECT (now() AT TIME ZONE 'Asia/Riyadh')::date AS today),
  open_orders AS (
    SELECT o.id, o.order_number, o.status::text AS status,
           (o.delivery_date AT TIME ZONE 'Asia/Riyadh')::date AS due,
           COALESCE((SELECT h.updated_at FROM public.order_history h WHERE h.order_id = o.id ORDER BY h.updated_at DESC LIMIT 1), o.created_at) AS since
      FROM public.orders o
     WHERE o.tenant_id = p_tenant_id AND o.is_test IS NOT TRUE
       AND o.status NOT IN ('delivered', 'cancelled')
       AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
  ),
  due_today AS (SELECT o.* FROM open_orders o, d WHERE o.due = d.today AND o.status NOT IN ('ready', 'partial_delivered')),
  overdue AS (SELECT o.* FROM open_orders o, d WHERE o.due < d.today AND o.status NOT IN ('ready', 'partial_delivered')),
  waiting AS (SELECT o.* FROM open_orders o WHERE o.status = 'ready' AND o.since < now() - interval '3 days'),
  stuck AS (
    SELECT o.* FROM open_orders o
     WHERE o.status IN ('measurements_taken', 'cutting', 'sewing', 'embroidery', 'ironing_packaging')
       AND o.since < now() - interval '4 days'
  ),
  unsent AS (
    SELECT t.invoice_number FROM public.tax_invoices t
     WHERE t.tenant_id = p_tenant_id AND t.signed_at IS NOT NULL
       AND COALESCE(t.zatca_status, '') NOT IN ('cleared', 'reported', 'no_trn', 'not_applicable')
       AND t.created_at < now() - interval '1 hour'
  )
  SELECT jsonb_build_object(
    'today', d.today,
    'hasOrders', EXISTS (SELECT 1 FROM public.orders o WHERE o.tenant_id = p_tenant_id AND o.is_test IS NOT TRUE),
    'dueToday', jsonb_build_object('count', (SELECT count(*) FROM due_today),
      'orders', COALESCE((SELECT jsonb_agg(jsonb_build_object('n', x.order_number, 'status', x.status)) FROM (SELECT * FROM due_today ORDER BY order_number LIMIT 5) x), '[]'::jsonb)),
    'overdue', jsonb_build_object('count', (SELECT count(*) FROM overdue),
      'orders', COALESCE((SELECT jsonb_agg(jsonb_build_object('n', x.order_number, 'days', d.today - x.due)) FROM (SELECT * FROM overdue ORDER BY due, order_number LIMIT 5) x), '[]'::jsonb)),
    'readyWaiting', jsonb_build_object('count', (SELECT count(*) FROM waiting),
      'orders', COALESCE((SELECT jsonb_agg(jsonb_build_object('n', x.order_number, 'days', d.today - (x.since AT TIME ZONE 'Asia/Riyadh')::date)) FROM (SELECT * FROM waiting ORDER BY since LIMIT 5) x), '[]'::jsonb)),
    'stuck', jsonb_build_object('count', (SELECT count(*) FROM stuck),
      'orders', COALESCE((SELECT jsonb_agg(jsonb_build_object('n', x.order_number, 'status', x.status, 'days', d.today - (x.since AT TIME ZONE 'Asia/Riyadh')::date)) FROM (SELECT * FROM stuck ORDER BY since LIMIT 5) x), '[]'::jsonb)),
    'openShiftSinceYesterday', EXISTS (
      SELECT 1 FROM public.shifts s
       WHERE s.tenant_id = p_tenant_id AND s.status = 'open'
         AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
         AND (s.start_time AT TIME ZONE 'Asia/Riyadh')::date < d.today),
    'zatcaUnsent', jsonb_build_object('count', (SELECT count(*) FROM unsent),
      'first', (SELECT u.invoice_number FROM unsent u ORDER BY u.invoice_number LIMIT 1)),
    'deliveredYesterday', (
      SELECT count(DISTINCT h.order_id) FROM public.order_history h JOIN public.orders o ON o.id = h.order_id
       WHERE h.tenant_id = p_tenant_id AND h.status = 'delivered' AND o.is_test IS NOT TRUE
         AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
         AND (h.updated_at AT TIME ZONE 'Asia/Riyadh')::date = d.today - 1),
    'lastWorkDay', (
      SELECT max((o.order_date AT TIME ZONE 'Asia/Riyadh')::date) FROM public.orders o
       WHERE o.tenant_id = p_tenant_id AND o.is_test IS NOT TRUE AND o.status <> 'cancelled'
         AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
         AND (o.order_date AT TIME ZONE 'Asia/Riyadh')::date < d.today)
  )
  FROM d;
$function$;
REVOKE ALL ON FUNCTION public.salem_shop_facts(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.salem_shop_facts(uuid, uuid) TO service_role;

-- cleanup_assistant_conversations(): from its snapshot (20270319000000), plus Salem's own messages and the
-- reminders that are done, after the same 30 days.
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
  DELETE FROM public.salem_nudges WHERE created_at < now() - interval '30 days';
  DELETE FROM public.salem_reminders
   WHERE COALESCE(delivered_at, cancelled_at) < now() - interval '30 days';
$function$;
