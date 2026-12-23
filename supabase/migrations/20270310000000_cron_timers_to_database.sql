-- seen-cron-timers-to-database-task.md, phase 1: the blog's scheduled publishing and the ZATCA queue ran on
-- GitHub Actions' timer, written as every 15 and every 5 minutes. In practice GitHub called them once every
-- 12 to 22 hours (31 runs each in the 7 days to 23 December, against 672 and 2016): posts came out up to 18
-- hours late, and a simplified invoice that failed at the sale waited as long for its retry (it has 24).
--
-- pg_cron (already running the trial lock, the print relay and the clean-ups) now calls the same two routes
-- with pg_net. The routes do not change; GitHub's workflows stay as a backup. The address and CRON_SECRET are
-- read from the vault by name (app_base_url, app_cron_secret), put there by the founder in the SQL editor --
-- never in a migration, in git or in a log. Without them the call does nothing and does not fail, so the same
-- migration runs on staging and on production. No table, nothing deleted.

CREATE EXTENSION IF NOT EXISTS pg_net;

-- The one caller of pg_net in this database: app_cron_http_failures() below reads every answer pg_net keeps
-- as one of these calls' (src/server/cronHealth.test.ts holds that no other migration calls net.http_*).
CREATE OR REPLACE FUNCTION public.app_cron_call(p_path text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
  v_base text;
BEGIN
  IF p_path IS NULL OR p_path NOT IN ('/api/cron/blog-rebuild-sweep', '/api/cron/zatca-queue') THEN
    RAISE EXCEPTION 'app_cron_call: path not allowed' USING ERRCODE = '22023';
  END IF;
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'app_cron_secret' LIMIT 1;
  SELECT decrypted_secret INTO v_base FROM vault.decrypted_secrets WHERE name = 'app_base_url' LIMIT 1;
  IF coalesce(v_secret, '') = '' OR coalesce(v_base, '') = '' THEN
    RAISE NOTICE 'app_cron_call: % not called, app_cron_secret or app_base_url is not in the vault', p_path;
    RETURN NULL;
  END IF;
  v_base := rtrim(btrim(v_base), '/');
  -- The secret goes to https://host only: not http, not a path or a query someone added by mistake.
  IF v_base !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?$' THEN
    RAISE NOTICE 'app_cron_call: % not called, app_base_url is not https://host', p_path;
    RETURN NULL;
  END IF;
  RETURN net.http_post(
    url := v_base || p_path,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    timeout_milliseconds := 30000
  );
END;
$$;
REVOKE ALL ON FUNCTION public.app_cron_call(text) FROM PUBLIC, anon, authenticated, service_role;

-- What platform-health reports: the answers that were not 200 (pg_net keeps them for 6 hours). The body is
-- left out: what a route answers is no secret, but it is not needed to know that something is wrong.
CREATE OR REPLACE FUNCTION public.app_cron_http_failures()
RETURNS TABLE (id bigint, status_code integer, error_msg text, created timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF to_regclass('net._http_response') IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY EXECUTE $q$
    SELECT r.id, r.status_code, left(r.error_msg, 300), r.created
      FROM net._http_response r
     WHERE r.status_code IS DISTINCT FROM 200
     ORDER BY r.created DESC
     LIMIT 50
  $q$;
END;
$$;
REVOKE ALL ON FUNCTION public.app_cron_http_failures() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_cron_http_failures() TO service_role;

-- Phase 2: GitHub's backup and this timer may call the sweep in the same minute. Both would read the same
-- last sweep and both commit a build. The sweep takes this for two minutes first; the other answers «busy».
-- It is not given back: the next sweep is minutes away, and one that failed is tried again after two.
CREATE OR REPLACE FUNCTION public.app_claim_blog_sweep()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_taken boolean;
BEGIN
  INSERT INTO saas_settings AS s (key, value, updated_at)
  VALUES ('blog_sweep_lease', to_jsonb(now() + interval '2 minutes'), now())
  ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()
   WHERE (s.value #>> '{}')::timestamptz <= now()
  RETURNING true INTO v_taken;
  RETURN coalesce(v_taken, false);
END;
$$;
REVOKE ALL ON FUNCTION public.app_claim_blog_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_claim_blog_sweep() TO service_role;

-- The two jobs (the same names again only move their times: cron.schedule updates a job by its name).
-- On staging the sweep answers «production-only» (staging writes nothing to git).
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('seen_blog_rebuild_sweep', '*/15 * * * *', $cron$SELECT public.app_cron_call('/api/cron/blog-rebuild-sweep');$cron$);
    PERFORM cron.schedule('seen_zatca_queue', '*/5 * * * *', $cron$SELECT public.app_cron_call('/api/cron/zatca-queue');$cron$);
  END IF;
END $outer$;
