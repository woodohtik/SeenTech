-- seen-vercel-usage-print-agent-task.md, phase 2: the print agent asks
-- Supabase directly, every 2 seconds, with the public key and its station's
-- token -- no Vercel function held open 24 hours a day.
--
--   * print_agent_claim_job: the station's token checked (sha-256 digests
--     compared, not the plain strings), «last seen» at most every 30 s, the
--     oldest queued job of that station taken (FOR UPDATE SKIP LOCKED: two
--     claims never take the same job) and returned; null when none.
--   * print_agent_report_result: the same as /api/print/agent/result --
--     done or failed, the error, the bytes -- for that station's job only.
--   * EXECUTE for anon only (the agent has the public key and its token).
--
-- Test: supabase/tests/print_agent_direct_test.sql
-- Rollback: supabase/rollbacks/20270127_print_agent_direct.down.sql

CREATE OR REPLACE FUNCTION public.app_print_station_ok(p_station_id text, p_agent_token text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.print_stations s
     WHERE s.id = p_station_id
       AND extensions.digest(COALESCE(p_agent_token, ''), 'sha256') = extensions.digest(s.agent_token, 'sha256'));
$$;
REVOKE ALL ON FUNCTION public.app_print_station_ok(text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.print_agent_claim_job(p_station_id text, p_agent_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  j public.print_jobs%ROWTYPE;
BEGIN
  IF NOT public.app_print_station_ok(p_station_id, p_agent_token) THEN
    RAISE EXCEPTION 'المحطة غير مسجّلة' USING ERRCODE = '42501';
  END IF;
  UPDATE public.print_stations SET last_seen_at = now()
   WHERE id = p_station_id AND last_seen_at < now() - interval '30 seconds';
  SELECT * INTO j FROM public.print_jobs
   WHERE station_id = p_station_id AND status = 'queued'
   ORDER BY created_at
   LIMIT 1
   FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE public.print_jobs SET status = 'sent', updated_at = now() WHERE id = j.id;
  RETURN jsonb_build_object(
    'id', j.id, 'stationId', j.station_id, 'target', j.target, 'printer', j.printer, 'host', j.host, 'port', j.port,
    'dataBase64', j.data_base64, 'docName', j.doc_name, 'copies', j.copies, 'status', 'sent',
    'createdAt', (extract(epoch FROM j.created_at) * 1000)::bigint);
END $$;

CREATE OR REPLACE FUNCTION public.print_agent_report_result(p_station_id text, p_agent_token text, p_job_id text, p_ok boolean, p_error text, p_bytes integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.app_print_station_ok(p_station_id, p_agent_token) THEN
    RAISE EXCEPTION 'المحطة غير مسجّلة' USING ERRCODE = '42501';
  END IF;
  UPDATE public.print_stations SET last_seen_at = now()
   WHERE id = p_station_id AND last_seen_at < now() - interval '30 seconds';
  UPDATE public.print_jobs
     SET status = CASE WHEN p_ok THEN 'done' ELSE 'failed' END,
         error = CASE WHEN p_ok THEN NULL ELSE left(COALESCE(NULLIF(p_error, ''), 'فشل غير محدد في الوسيط.'), 600) END,
         bytes = COALESCE(NULLIF(p_bytes, 0), bytes),
         updated_at = now()
   WHERE id = p_job_id AND station_id = p_station_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'المهمة غير موجودة' USING ERRCODE = 'P0002'; END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

REVOKE ALL ON FUNCTION public.print_agent_claim_job(text, text) FROM PUBLIC, authenticated;
REVOKE ALL ON FUNCTION public.print_agent_report_result(text, text, text, boolean, text, integer) FROM PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.print_agent_claim_job(text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.print_agent_report_result(text, text, text, boolean, text, integer) TO anon;
