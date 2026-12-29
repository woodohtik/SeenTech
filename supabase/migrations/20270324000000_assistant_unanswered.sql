-- seen-assistant-admin-task.md, phase 4: the questions Salem couldn't answer.
--
-- Salem calls cantAnswer (a tool with no execute: no second call to the provider) after its reply, or the server
-- sees a technical failure; the question is kept here for the platform admin, grouped by topic. Founder answers:
--  * six reasons (question 12); a permission refusal, the daily limit and an empty but right answer are not here.
--  * the question's text stays 90 days, then only the topic and the count (question 14). Phones, emails and any
--    number of 4 digits or more are hidden before it is written; the employee's name is never kept.
--  * «علّمه الجواب»: for explanations, to every shop, at most 50 answers of 500 letters (question 15).
-- Same lock as the other assistant tables: the server (service_role) only.

-- ── Hiding: phones, emails and numbers of 4 digits or more, in any digits.
CREATE OR REPLACE FUNCTION public.assistant_mask(p_text text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v text;
  m text;
BEGIN
  IF p_text IS NULL THEN RETURN NULL; END IF;
  v := translate(p_text, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  v := regexp_replace(v, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[إيميل]', 'g');
  -- A number with its spaces and dashes (+966 55 123 4567) is one number; the longest first.
  FOR m IN SELECT n FROM (SELECT DISTINCT x[1] AS n FROM regexp_matches(v, '(\+?[0-9](?:[0-9 -]*[0-9])?)', 'g') AS x) s ORDER BY length(n) DESC LOOP
    IF length(regexp_replace(m, '[^0-9]', '', 'g')) >= 4 THEN
      v := replace(v, m, '[رقم]');
    END IF;
  END LOOP;
  RETURN v;
END;
$function$;

-- ── A topic's key: أ/إ/آ as ا, ة as ه, ى as ي, no marks, one space.
CREATE OR REPLACE FUNCTION public.assistant_topic_key(p_topic text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT btrim(regexp_replace(regexp_replace(
           translate(lower(coalesce(p_topic, '')), 'أإآٱةى', 'ااااهي'),
           '[ًٌٍَُِّْـ؟?!.,،:؛"''()]', '', 'g'), '\s+', ' ', 'g'));
$function$;

CREATE TABLE IF NOT EXISTS public.assistant_unanswered_topics (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_key   text NOT NULL UNIQUE CHECK (char_length(topic_key) BETWEEN 1 AND 60),
  topic       text NOT NULL CHECK (char_length(topic) BETWEEN 1 AND 40),
  reason      text NOT NULL CHECK (reason IN ('cant_do', 'no_data', 'no_explain', 'not_understood', 'technical', 'outside')),
  status      text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'working', 'solved', 'ignored')),
  asked       integer NOT NULL DEFAULT 0 CHECK (asked >= 0),
  came_back   boolean NOT NULL DEFAULT false,             -- asked again after «solved»
  merged_into uuid REFERENCES public.assistant_unanswered_topics(id) ON DELETE SET NULL,
  first_at    timestamptz NOT NULL DEFAULT now(),
  last_at     timestamptz NOT NULL DEFAULT now(),
  solved_at   timestamptz
);
ALTER TABLE public.assistant_unanswered_topics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_unanswered_topics FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.assistant_unanswered (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic_id   uuid NOT NULL REFERENCES public.assistant_unanswered_topics(id) ON DELETE CASCADE,
  tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  question   text CHECK (question IS NULL OR char_length(question) <= 1000),  -- hidden, then wiped after 90 days
  reply      text CHECK (reply IS NULL OR char_length(reply) <= 300),
  reason     text NOT NULL CHECK (reason IN ('cant_do', 'no_data', 'no_explain', 'not_understood', 'technical', 'outside')),
  page       text CHECK (page IS NULL OR char_length(page) <= 32),
  channel    text NOT NULL DEFAULT 'app' CHECK (channel IN ('app', 'whatsapp')),
  input      text NOT NULL DEFAULT 'text' CHECK (input IN ('text', 'voice')),
  source     text NOT NULL DEFAULT 'salem' CHECK (source IN ('salem', 'server', 'rating')),
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assistant_unanswered_topic_idx ON public.assistant_unanswered (topic_id, at DESC);
CREATE INDEX IF NOT EXISTS assistant_unanswered_at_idx ON public.assistant_unanswered (at);
ALTER TABLE public.assistant_unanswered ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_unanswered FROM anon, authenticated;

-- ── «علّمه الجواب»: in the fixed part of Salem's instructions, for every shop.
CREATE TABLE IF NOT EXISTS public.assistant_answers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id   uuid REFERENCES public.assistant_unanswered_topics(id) ON DELETE SET NULL,
  question   text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 200),
  answer     text NOT NULL CHECK (char_length(answer) BETWEEN 1 AND 500),
  created_by text CHECK (created_by IS NULL OR char_length(created_by) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.assistant_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_answers FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.assistant_answers_cap()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('assistant_answers_cap'));
  IF (SELECT count(*) FROM assistant_answers) >= 50 THEN
    RAISE EXCEPTION 'assistant_answers_full' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS assistant_answers_cap ON public.assistant_answers;
CREATE TRIGGER assistant_answers_cap BEFORE INSERT ON public.assistant_answers FOR EACH ROW EXECUTE FUNCTION public.assistant_answers_cap();
REVOKE EXECUTE ON FUNCTION public.assistant_answers_cap() FROM PUBLIC, anon, authenticated;

-- ── One question recorded: hidden, grouped by topic, counted. Returns the topic's id.
CREATE OR REPLACE FUNCTION public.assistant_record_unanswered(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_reason text := p->>'reason';
  v_topic  text;
  v_key    text;
  v_id     uuid;
  v_into   uuid;
  v_depth  int := 0;
BEGIN
  IF v_reason IS NULL OR v_reason NOT IN ('cant_do', 'no_data', 'no_explain', 'not_understood', 'technical', 'outside') THEN
    RAISE EXCEPTION 'unknown reason: %', v_reason USING ERRCODE = '22023';
  END IF;
  -- The topic is general (no names or numbers, the instructions say); the numbers are taken out anyway.
  v_topic := left(btrim(regexp_replace(assistant_mask(coalesce(p->>'topic', '')), '\[رقم\]|\[إيميل\]', '', 'g')), 40);
  v_key := left(assistant_topic_key(v_topic), 60);
  IF v_key = '' THEN
    v_topic := 'بدون موضوع'; v_key := assistant_topic_key(v_topic);
  END IF;

  SELECT id, merged_into INTO v_id, v_into FROM assistant_unanswered_topics WHERE topic_key = v_key FOR UPDATE;
  IF v_id IS NULL THEN
    INSERT INTO assistant_unanswered_topics (topic_key, topic, reason, asked) VALUES (v_key, v_topic, v_reason, 1)
    ON CONFLICT (topic_key) DO NOTHING RETURNING id INTO v_id;
    IF v_id IS NULL THEN  -- another turn wrote it a moment ago
      SELECT id, merged_into INTO v_id, v_into FROM assistant_unanswered_topics WHERE topic_key = v_key FOR UPDATE;
    ELSE
      v_into := NULL; v_depth := -1;  -- new: counted already
    END IF;
  END IF;
  IF v_depth = 0 THEN
    WHILE v_into IS NOT NULL AND v_depth < 10 LOOP  -- a merged topic counts on the one it joined
      v_id := v_into; v_depth := v_depth + 1;
      SELECT merged_into INTO v_into FROM assistant_unanswered_topics WHERE id = v_id;
    END LOOP;
    UPDATE assistant_unanswered_topics
       SET asked = asked + 1, last_at = now(),
           came_back = came_back OR status = 'solved',
           status = CASE WHEN status = 'solved' THEN 'new' ELSE status END
     WHERE id = v_id;
  END IF;

  INSERT INTO assistant_unanswered (topic_id, tenant_id, question, reply, reason, page, channel, input, source)
  VALUES (v_id, (p->>'tenant_id')::uuid,
          left(assistant_mask(nullif(btrim(p->>'question'), '')), 1000),
          left(assistant_mask(nullif(btrim(p->>'reply'), '')), 300),
          v_reason, left(p->>'page', 32),
          coalesce(nullif(p->>'channel', ''), 'app'), coalesce(nullif(p->>'input', ''), 'text'), coalesce(nullif(p->>'source', ''), 'salem'));
  RETURN v_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.assistant_record_unanswered(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_record_unanswered(jsonb) TO service_role;

-- ── Two topics that are one: the first joins the second, with its questions and its count.
CREATE OR REPLACE FUNCTION public.assistant_merge_topics(p_from uuid, p_into uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_from assistant_unanswered_topics;
BEGIN
  IF p_from IS NULL OR p_into IS NULL OR p_from = p_into THEN
    RAISE EXCEPTION 'two different topics' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_from FROM assistant_unanswered_topics WHERE id = p_from AND merged_into IS NULL FOR UPDATE;
  PERFORM 1 FROM assistant_unanswered_topics WHERE id = p_into AND merged_into IS NULL FOR UPDATE;
  IF v_from.id IS NULL OR NOT FOUND THEN
    RAISE EXCEPTION 'topic not found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE assistant_unanswered SET topic_id = p_into WHERE topic_id = p_from;
  UPDATE assistant_unanswered_topics SET merged_into = p_into WHERE merged_into = p_from;
  UPDATE assistant_unanswered_topics
     SET asked = asked + v_from.asked, first_at = least(first_at, v_from.first_at), last_at = greatest(last_at, v_from.last_at)
   WHERE id = p_into;
  UPDATE assistant_unanswered_topics SET merged_into = p_into, asked = 0 WHERE id = p_from;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.assistant_merge_topics(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_merge_topics(uuid, uuid) TO service_role;

-- ── An answer taught: saved, and its topic marked «solved».
CREATE OR REPLACE FUNCTION public.assistant_save_answer(p_topic uuid, p_question text, p_answer text, p_by text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO assistant_answers (topic_id, question, answer, created_by)
  VALUES (p_topic, btrim(p_question), btrim(p_answer), left(p_by, 200)) RETURNING id INTO v_id;
  IF p_topic IS NOT NULL THEN
    UPDATE assistant_unanswered_topics SET status = 'solved', solved_at = now() WHERE id = p_topic;
  END IF;
  RETURN v_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.assistant_save_answer(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_save_answer(uuid, text, text, text) TO service_role;

-- ── The tab's list: the topics (merged ones inside the one they joined), each with its last questions.
CREATE OR REPLACE FUNCTION public.assistant_unanswered_list()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'new_count', (SELECT count(*) FROM assistant_unanswered_topics WHERE merged_into IS NULL AND status = 'new'),
    'topics', coalesce((
      SELECT jsonb_agg(row ORDER BY (row->>'status') = 'new' DESC, row->>'last_at' DESC)
        FROM (
          SELECT jsonb_build_object(
                   'id', t.id, 'topic', t.topic, 'reason', t.reason, 'status', t.status, 'asked', t.asked,
                   'came_back', t.came_back, 'first_at', t.first_at, 'last_at', t.last_at,
                   'shops', (SELECT count(DISTINCT u.tenant_id) FROM assistant_unanswered u WHERE u.topic_id = t.id),
                   'examples', coalesce((
                     SELECT jsonb_agg(jsonb_build_object('question', e.question, 'reply', e.reply, 'page', e.page,
                                                         'channel', e.channel, 'input', e.input, 'reason', e.reason, 'at', e.at) ORDER BY e.at DESC)
                       FROM (SELECT * FROM assistant_unanswered u
                              WHERE u.topic_id = t.id AND u.question IS NOT NULL ORDER BY u.at DESC LIMIT 5) e), '[]'::jsonb)
                 ) AS row
            FROM assistant_unanswered_topics t
           WHERE t.merged_into IS NULL
           ORDER BY (t.status = 'new') DESC, t.last_at DESC
           LIMIT 300
        ) s), '[]'::jsonb));
$function$;
REVOKE EXECUTE ON FUNCTION public.assistant_unanswered_list() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_unanswered_list() TO service_role;

-- ── After 90 days, the text goes; the topic and its count stay (question 14).
CREATE OR REPLACE FUNCTION public.cleanup_assistant_unanswered()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  UPDATE public.assistant_unanswered SET question = NULL, reply = NULL
   WHERE at < now() - interval '90 days' AND (question IS NOT NULL OR reply IS NOT NULL);
$function$;
REVOKE EXECUTE ON FUNCTION public.cleanup_assistant_unanswered() FROM PUBLIC, anon, authenticated;

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('seen_assistant_unanswered_cleanup', '29 3 * * *', $cron$SELECT public.cleanup_assistant_unanswered();$cron$);
  END IF;
END $outer$;

REVOKE EXECUTE ON FUNCTION public.assistant_mask(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.assistant_topic_key(text) FROM PUBLIC, anon, authenticated;
