-- seen-legal-final-decisions-2026-12-07.md, phase 2 item 1 (decision 15) and the
-- partner's agreement (seen-trust-compliance-task.md, phase 4).
--
-- 1. The smart assistant is locked for a shop until its owner turns it on, after
--    reading the notice that names the provider and the country (the final
--    texts' section 6). Each turning on and off is a line in
--    assistant_opt_in_events: the shop, on or off, the provider named in the
--    notice, who, and when. The shop's state is its last line. Lines are added
--    by set_assistant_opt_in() only -- the shop's owner, no one else, not the
--    platform's staff looking into the shop.
--    The server (POST /api/chat) answers only when the last line is "on" for
--    the provider that is active now: a change of provider asks the owner again.
--    Every shop starts with no line: the shops that use the assistant today see
--    the notice at their first use after this.
--
-- 2. A referral partner's agreement is recorded as a shop owner's is: the
--    versions agreed to and the time, on the partner's own row, by
--    accept_partner_legal_terms().
--
-- Test: supabase/tests/assistant_owner_optin_test.sql
-- Rollback: supabase/rollbacks/20270217_assistant_owner_optin_partner_terms.down.sql

-- 1 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assistant_opt_in_events (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled   boolean     NOT NULL,
  provider  text        NOT NULL,
  by_uid    text        NOT NULL,
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assistant_opt_in_events_tenant ON public.assistant_opt_in_events (tenant_id, id DESC);
ALTER TABLE public.assistant_opt_in_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_opt_in_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.assistant_opt_in_events TO authenticated;
DROP POLICY IF EXISTS assistant_opt_in_events_read ON public.assistant_opt_in_events;
CREATE POLICY assistant_opt_in_events_read ON public.assistant_opt_in_events FOR SELECT TO authenticated
  USING (tenant_id = public.app_current_tenant_id() OR public.app_is_super_admin());

CREATE OR REPLACE FUNCTION public.set_assistant_opt_in(p_on boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_tenant   uuid := public.app_current_tenant_id();
  v_uid      text := public.app_current_uid();
  v_provider text;
BEGIN
  IF p_on IS NULL OR v_tenant IS NULL OR v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = v_tenant AND t.owner_uid = v_uid) THEN
    RAISE EXCEPTION 'تفعيل المساعد الذكي وإيقافه لصاحب المحل فقط' USING ERRCODE = '42501';
  END IF;
  SELECT active_provider INTO v_provider FROM public.assistant_settings WHERE id = 'global';
  IF COALESCE(btrim(v_provider), '') = '' THEN
    RAISE EXCEPTION 'المساعد الذكي غير متاح الآن' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid)
  VALUES (v_tenant, p_on, v_provider, v_uid);
  RETURN jsonb_build_object('enabled', p_on, 'provider', v_provider, 'at', now());
END $$;
REVOKE ALL ON FUNCTION public.set_assistant_opt_in(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_assistant_opt_in(boolean) TO authenticated;

-- 2 ---------------------------------------------------------------------------
ALTER TABLE public.referral_partners
  ADD COLUMN IF NOT EXISTS terms_version     text,
  ADD COLUMN IF NOT EXISTS privacy_version   text,
  ADD COLUMN IF NOT EXISTS legal_accepted_at timestamptz;

CREATE OR REPLACE FUNCTION public.accept_partner_legal_terms(p_terms_version text, p_privacy_version text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(btrim(p_terms_version), '') = '' OR COALESCE(btrim(p_privacy_version), '') = '' OR length(p_terms_version) > 40 OR length(p_privacy_version) > 40 THEN
    RAISE EXCEPTION 'نسخة غير صالحة' USING ERRCODE = '22023';
  END IF;
  UPDATE public.referral_partners
     SET terms_version = p_terms_version, privacy_version = p_privacy_version, legal_accepted_at = now()
   WHERE uid = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object('terms_version', p_terms_version, 'privacy_version', p_privacy_version, 'accepted_at', now());
END $$;
REVOKE ALL ON FUNCTION public.accept_partner_legal_terms(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_partner_legal_terms(text, text) TO authenticated;
