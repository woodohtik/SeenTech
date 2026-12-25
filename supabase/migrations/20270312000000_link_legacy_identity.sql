-- seen-legacy-account-relink-task.md, phase 1: link_legacy_identity().
--
-- People who used Seen before the move to Supabase sign in with the same email and get a new uid;
-- their staff row, their shop and their sign-up request still carry the old one (28 characters, not
-- in auth.users), so get_session_identity found nothing and sent them to sign-up.
--
-- This moves those rows to the account signed in now, by its CONFIRMED email only:
--   * a row of a live account (its uid in auth.users) is never touched;
--   * an old users row with the email is kept, its email freed as «<email>.old-<first 8 of id>»;
--   * the email of another live account: {"status":"email_conflict"}, nothing changed;
--   * a person who already has a row in a shop on the new account gets no second one there;
--   * saas_users (the platform's admins) is NEVER linked: one legacy_admin_unlinked line in
--     saas_security_logs (not twice in 24 hours) and legacy_admin = true; the founder links by hand.
--
-- The rows it moves are not the caller's yet, so the client-side guards (staff_identity_guard,
-- staff_column_protection_guard, users_self_write_guard, the tenants guards) would refuse them. For the
-- few statements below the request is marked as the server's (role service_role, same sub), exactly
-- what those guards let through, and put back before returning; on any error the transaction rolls
-- the setting back with everything else.
--
-- Rollback: supabase/rollbacks/20270312_link_legacy_identity.down.sql (drops the function; rows it
-- linked stay linked -- they are the people's own).

CREATE OR REPLACE FUNCTION public.link_legacy_identity()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_email text;
  v_name text;
  v_phone text;
  v_claims text := current_setting('request.jwt.claims', true);
  v_users_row text := 'none';
  v_old_id text;
  v_old_email text;
  v_staff int := 0;
  v_tenants int := 0;
  v_requests int := 0;
  v_admin_uid text;
  v_has_legacy boolean;
  v_legacy_admin boolean := false;
  v_log_user text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'skipped');
  END IF;

  SELECT lower(u.email), coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'), u.phone
    INTO v_email, v_name, v_phone
    FROM auth.users u
   WHERE u.id::text = v_uid AND u.email_confirmed_at IS NOT NULL AND coalesce(u.email, '') <> '';
  IF v_email IS NULL THEN
    RETURN jsonb_build_object('status', 'skipped');
  END IF;

  -- One call at a time for this account (Login and AuthContext may ask together).
  PERFORM pg_advisory_xact_lock(hashtext('link_legacy_identity:' || v_uid));

  -- The email on another LIVE account's users row: nothing to do here.
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = v_uid) THEN
    SELECT id, email::text INTO v_old_id, v_old_email FROM users WHERE lower(email::text) = v_email LIMIT 1;
    IF v_old_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = v_old_id) THEN
      RETURN jsonb_build_object('status', 'email_conflict');
    END IF;
  END IF;

  -- The server's request, for the guarded writes below (same sub: auth.uid() is unchanged).
  PERFORM set_config('request.jwt.claims',
    (coalesce(nullif(v_claims, ''), '{}')::jsonb || jsonb_build_object('role', 'service_role', 'sub', v_uid))::text, true);

  -- Anything old to link for this email?
  v_has_legacy :=
       EXISTS (SELECT 1 FROM staff s WHERE lower(s.email::text) = v_email
                 AND (s.uid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = s.uid)))
    OR EXISTS (SELECT 1 FROM tenants t WHERE lower(t.owner_email::text) = v_email
                 AND (t.owner_uid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = t.owner_uid)))
    OR EXISTS (SELECT 1 FROM tailor_requests r WHERE lower(r.email::text) = v_email
                 AND (r.uid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = r.uid)));

  -- users: this account's row first (tenants and tailor_requests point at it). An old row with the email is kept, its email freed. A brand-new
  -- sign-up (nothing old at all) is left to the sign-up form, which writes its own row.
  IF EXISTS (SELECT 1 FROM users WHERE id = v_uid) THEN
    v_users_row := 'existed';
  ELSE
    IF v_old_id IS NOT NULL THEN
      UPDATE users SET email = (v_old_email || '.old-' || left(v_old_id, 8))
       WHERE id = v_old_id;
    END IF;
    IF v_old_id IS NOT NULL OR v_has_legacy THEN
      INSERT INTO users (id, email, display_name, phone)
      VALUES (v_uid, v_email, coalesce(nullif(v_name, ''), 'Owner'), coalesce(v_phone, ''));
      v_users_row := 'created';
    END IF;
  END IF;


  -- staff: the person's old rows, not in a shop where they already have a row on this account.
  WITH moved AS (
    UPDATE staff s SET uid = v_uid
     WHERE lower(s.email::text) = v_email
       AND (s.uid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = s.uid))
       AND NOT EXISTS (SELECT 1 FROM staff mine WHERE mine.tenant_id = s.tenant_id AND mine.uid = v_uid)
    RETURNING 1)
  SELECT count(*) INTO v_staff FROM moved;

  -- tenants: the shops this email owns on an old account.
  WITH moved AS (
    UPDATE tenants t SET owner_uid = v_uid
     WHERE lower(t.owner_email::text) = v_email
       AND (t.owner_uid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = t.owner_uid))
    RETURNING 1)
  SELECT count(*) INTO v_tenants FROM moved;

  -- tailor_requests: the sign-up request, same rule.
  WITH moved AS (
    UPDATE tailor_requests r SET uid = v_uid
     WHERE lower(r.email::text) = v_email
       AND (r.uid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = r.uid))
    RETURNING 1)
  SELECT count(*) INTO v_requests FROM moved;

  -- saas_users: never linked. A line for the founder, once in 24 hours.
  SELECT sa.uid INTO v_admin_uid FROM saas_users sa
   WHERE lower(sa.email::text) = v_email
     AND NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id::text = sa.uid)
   LIMIT 1;
  IF v_admin_uid IS NOT NULL THEN
    v_legacy_admin := true;
    v_log_user := CASE WHEN EXISTS (SELECT 1 FROM users WHERE id = v_uid) THEN v_uid END;
    IF NOT EXISTS (
      SELECT 1 FROM saas_security_logs l
       WHERE l.action = 'legacy_admin_unlinked'
         AND (l.user_id = v_uid OR lower(l.user_email::text) = v_email)
         AND l.occurred_at > now() - interval '24 hours'
    ) THEN
      INSERT INTO saas_security_logs (user_id, user_email, action, details)
      VALUES (v_log_user, v_email, 'legacy_admin_unlinked', v_admin_uid);
    END IF;
  END IF;

  -- The request as it was.
  PERFORM set_config('request.jwt.claims', coalesce(v_claims, ''), true);

  RETURN jsonb_build_object(
    'status', 'ok',
    'users_row', v_users_row,
    'staff', v_staff,
    'tenants', v_tenants,
    'requests', v_requests,
    'legacy_admin', v_legacy_admin
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.link_legacy_identity() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.link_legacy_identity() FROM anon;
GRANT EXECUTE ON FUNCTION public.link_legacy_identity() TO authenticated;
