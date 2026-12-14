import React, { useState, useEffect, useCallback } from 'react';
import { endActingSession } from '../lib/actingSession';
import { PRIVACY_VERSION, TERMS_VERSION } from '../legal/legalVersions';
import { formatSaudiPhone, validateSaudiPhone } from '../utils/phoneUtils';
import { supabase } from '../lib/supabase/client';
import { Scissors, Send, CheckCircle, Mail, Lock, Phone, User, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import Branding from './Branding';
import { IconInput } from './ui/IconInput';
import { PasswordInput } from './ui/PasswordInput';
import { Button } from './ui/Button';
import { AuthTopBar } from './auth/AuthTopBar';
import { AuthHero } from './auth/AuthHero';
import { AuthErrorAlert } from './auth/AuthErrorAlert';
import { looksLikeEmail, looksLikeFullName, useAuthFieldChecks } from './auth/useAuthFieldChecks';
import { PasswordStrengthMeter } from './auth/PasswordStrengthMeter';
import { AcceptLegalCheckbox } from './auth/AcceptLegalCheckbox';
import { isAcceptablePassword } from '../lib/passwordRules';
import { AuthKindError, classifyAuthError, describeAuthError } from '../utils/authErrorUtils';
import { captureReferralCode } from '../lib/referralCode';
import { recordPendingReferral } from '../lib/referralSignup';
import { GoogleButton, OrDivider } from './auth/GoogleButton';

type ViewMode = 'login' | 'register' | 'forgot-password' | 'reset-sent';

/** `footer`: the policy links, drawn as the last thing in the form's column (seen-auth-page-polish-task.md). */
export default function Login({ footer }: { footer?: React.ReactNode } = {}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Keep ?ref= as soon as the page opens: Google sign-up rewrites this URL (seen-referral-program-fix-unify-task.md).
  useEffect(() => { captureReferralCode(); }, []);
  const [view, setView] = useState<ViewMode>(() => {
    const mode = searchParams.get('view');
    if (mode === 'register') return 'register';
    if (mode === 'forgot-password') return 'forgot-password';
    return 'login';
  });
  const [loading, setLoading] = useState(false);
  const [error, setErrorText] = useState<string | null>(null);
  // seen-login-error-messages-task.md: for the errors the person cannot fix
  // by typing something else, the code and a way to try the same request again.
  const [errorHelp, setErrorHelp] = useState<{ code: string; retry?: () => void } | null>(null);
  const setError = useCallback((message: string | null) => {
    setErrorText(message);
    setErrorHelp(null);
  }, []);
  // One sentence in the customer's language -- never the error's own text,
  // a link, or the names of the services behind the app.
  const showAuthError = useCallback(async (err: unknown, retry?: () => void) => {
    const friendly = await describeAuthError(err);
    setErrorText(friendly.message);
    setErrorHelp(friendly.needsHelp ? { code: friendly.code, retry } : null);
  }, []);
  const [rememberMe, setRememberMe] = useState(false);

  // Form States
  const [loginId, setLoginId] = useState(''); // Email or Phone
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  // P5 (PLATFORM-01): signing up means agreeing to the terms and the privacy policy.
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [googleUser, setGoogleUser] = useState<any>(null);

  // The fields' own checks (seen-auth-page-polish-task.md): what each says, and whether it may be sent.
  const checks = useAuthFieldChecks();
  const { reset: resetChecks } = checks;
  useEffect(() => { resetChecks(); }, [view, resetChecks]);
  const required = (value: string) => (value.trim() ? undefined : t('validation.required'));
  const loginIdCheck = {
    error: required(loginId) ?? (loginId.includes('@') ? (looksLikeEmail(loginId) ? undefined : t('login.errors.invalid_email'))
      : (validateSaudiPhone(loginId) ? undefined : t('login.errors.invalid_login_id'))),
    valid: true,
  };
  const passwordCheck = { error: required(password) };
  const nameCheck = { error: required(fullName), valid: looksLikeFullName(fullName) };
  const phoneCheck = { error: validateSaudiPhone(regPhone) ? undefined : t('login.errors.invalid_phone'), valid: true };
  const emailCheck = { error: required(regEmail) ?? (looksLikeEmail(regEmail) ? undefined : t('login.errors.invalid_email')), valid: true };
  const regPasswordCheck = { error: googleUser ? undefined : required(regPassword) ?? (isAcceptablePassword(regPassword) ? undefined : t('login.errors.weak_password')), valid: true };

  // Load remembered loginId and ensure Arabic is default if language is not set
  useEffect(() => {
    // Ensure Arabic is default if no language is selected or if cleared
    const currentLng = localStorage.getItem('i18nextLng');
    if (!currentLng || (currentLng !== 'ar' && currentLng !== 'en' && currentLng !== 'ur')) {
      localStorage.setItem('i18nextLng', 'ar');
      i18n.changeLanguage('ar');
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = 'ar';
    } else {
      const dir = i18n.language === 'en' ? 'ltr' : 'rtl';
      document.documentElement.dir = dir;
      document.documentElement.lang = i18n.language;
    }

    const saved = localStorage.getItem('rememberedUser');
    if (saved) {
      setLoginId(saved);
      setRememberMe(true);
    }

    if (view === 'login') {
      localStorage.removeItem('is_registering');
      setGoogleUser(null);
    }
  }, []);

  // Sync view state dynamically when searchParams changes
  useEffect(() => {
    const mode = searchParams.get('view');
    if (mode === 'register') {
      setView('register');
    } else if (mode === 'forgot-password') {
      setView('forgot-password');
    } else {
      setView('login');
    }
  }, [searchParams]);

  // Shared by the Google Identity Services callback below: detect whether
  // this Google identity already has an account, and if not, drop the user
  // into the register form pre-filled from their profile. Previously this
  // ran in a useEffect gated on a `?oauth=google` redirect-return URL param
  // (signInWithOAuth navigated away to Google and back) -- switched to a
  // client-side credential flow (see below) that never leaves the page, so
  // this now just runs directly once a credential comes back.
  const handleGoogleAuthedUser = useCallback(async (nextUser: any) => {
    try {
      const uid = nextUser.id;
      const email = nextUser.email || '';
      const displayName = nextUser.user_metadata?.full_name || nextUser.user_metadata?.name || '';

      // SECURITY: super_admin/SaaS-staff status is never granted here from
      // an email match — it's resolved below purely from existing
      // saas_users/staff/tenant rows, exactly like any other account.
      const { error: gUserError } = await supabase.from('users').upsert({
        id: uid,
        email,
        display_name: displayName || 'Owner',
        phone: nextUser.phone || ''
      });

      if (gUserError && (gUserError.message?.includes('row-level security') || gUserError.code === '42501')) {
        throw new AuthKindError('account_setup');
      }

      const [tenantRes, requestRes, staffRes, saasRes] = await Promise.all([
        supabase.from('tenants').select('*').eq('owner_email', email).maybeSingle(),
        supabase.from('tailor_requests').select('*').eq('uid', uid).maybeSingle(),
        // pin_hash intentionally excluded -- SELECT on it is revoked for
        // authenticated/anon at the DB level (see rls-audit fix migration);
        // only used for its truthiness below anyway.
        supabase.from('staff').select('id').or(`uid.eq.${uid},email.eq.${email}`).maybeSingle(),
        supabase.from('saas_users').select('role').eq('uid', uid).maybeSingle()
      ]);

      if (saasRes.data) {
        localStorage.removeItem('is_registering');
        (window as any).refreshAuthData?.();
        navigate('/admin/dashboard', { replace: true });
        return;
      }

      const hasAccount = tenantRes.data || requestRes.data || staffRes.data;

      if (hasAccount) {
        localStorage.removeItem('is_registering');
        (window as any).refreshAuthData?.();
        navigate('/', { replace: true });
        return;
      }

      // No account exists yet: transfer to Register view and pre-fill fields.
      // is_registering stays set until handleRegister finishes, so AuthContext
      // doesn't try to route this (accountless) session anywhere meanwhile.
      setGoogleUser(nextUser);
      setView('register');
      setFullName(displayName);
      setRegEmail(email);
      setRegPhone(nextUser.phone || '');
      navigate('/login?view=register', { replace: true });
    } catch (err: any) {
      localStorage.removeItem('is_registering');
      console.error('Google auth handling error:', err);
      await showAuthError(err);
    } finally {
      setLoading(false);
    }
  }, [navigate, showAuthError]);

  // Google Identity Services delivers a credential (ID token) directly to
  // this callback, without ever navigating away from the page -- unlike
  // supabase.auth.signInWithOAuth's redirect flow, whose account-chooser
  // screen always showed the raw Supabase project URL ("continue to
  // yodvqhdjzjyhvrlhguzf.supabase.co") because the redirect_uri Google saw
  // was Supabase's own domain. Here the request originates from this page's
  // own origin (registered as an Authorized JavaScript origin on the Google
  // Cloud OAuth client), so Google shows the app's own branding instead.
  const handleGoogleCredentialResponse = useCallback(async (response: { credential: string }) => {
    setLoading(true);
    setError(null);
    localStorage.setItem('is_registering', 'true');
    localStorage.setItem('is_registering_at', String(Date.now()));
    try {
      const { data, error: signInError } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: response.credential,
      });
      if (signInError) throw signInError;
      if (!data.user) throw new Error('no_session');
      await handleGoogleAuthedUser(data.user);
    } catch (err: any) {
      localStorage.removeItem('is_registering');
      console.error('Google Sign-In error:', err);
      await showAuthError(err);
      setLoading(false);
    }
  }, [handleGoogleAuthedUser, setError, showAuthError]);

  // Leaving the Google account half-way (sign-up not finished): the session
  // ends, and the form is as it was. Shared by «تسجيل الدخول» and «استخدم بريداً آخر».
  const leaveGoogleAccount = async () => {
    localStorage.removeItem('is_registering');
    setGoogleUser(null);
    try {
      // S-35 (audit 2026-11-22): the PIN session ends with the sign-in, on the server too.
      await endActingSession();
      await supabase.auth.signOut();
    } catch (e) {
      console.error(e);
    }
  };

  // Phone Formatting Logic
  const validatePhone = (phone: string) => {
    return validateSaudiPhone(phone);
  };

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (checks.blocks([['loginId', loginIdCheck], ['password', passwordCheck]])) return;
    void signIn();
  };

  const signIn = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!loginId.includes('@')) {
        // P6: the server signs in with the phone and returns the session.
        const res = await fetch('/api/auth/sign-in-with-phone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: formatSaudiPhone(loginId), password }),
        });
        const body = await res.json().catch(() => null);
        if (res.status === 429) throw new AuthKindError('rate_limited');
        if (res.status >= 500) throw new AuthKindError('server');
        if (!res.ok || !body?.session?.access_token) throw new AuthKindError('phone_or_password_wrong');
        const { error: sessionErr } = await supabase.auth.setSession(body.session);
        if (sessionErr) throw sessionErr;
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({ email: loginId, password });
        if (signInErr) throw signInErr;
      }

      if (rememberMe) {
        localStorage.setItem('rememberedUser', loginId);
      } else {
        localStorage.removeItem('rememberedUser');
      }
    } catch (err: unknown) {
      // The detail is for us (the console and the error log), never the password.
      console.error('Login Error:', err);
      await showAuthError(err, () => { void signIn(); });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (checks.blocks([['fullName', nameCheck], ['regPhone', phoneCheck], ['regEmail', emailCheck], ['regPassword', regPasswordCheck]])) return;
    if (!acceptedLegal) {
      setError(t('login.errors.accept_terms_required'));
      checks.shake('legal');
      return;
    }
    void register();
  };

  const register = async () => {
    if (!validatePhone(regPhone)) {
      setError(t('login.errors.invalid_phone'));
      return;
    }
    // P6 (SECURITY-17): at least 8 characters with letters and digits -- the
    // same rule as the auth server (minimum_password_length 8, letters_digits).
    if (!googleUser && !isAcceptablePassword(regPassword)) {
      setError(t('login.errors.weak_password'));
      return;
    }
    if (!acceptedLegal) {
      setError(t('login.errors.accept_terms_required'));
      return;
    }

    setLoading(true);
    setError(null);
    const formattedPhone = formatSaudiPhone(regPhone);

    try {
      // Check if phone or email already exists in Supabase
      const [phoneRes, emailRes] = await Promise.all([
        supabase.from('tailor_requests').select('id').eq('phone', formattedPhone),
        supabase.from('tailor_requests').select('id').eq('email', regEmail)
      ]);
      // No connection: say so now, before an account is half made.
      const offline = [phoneRes.error, emailRes.error].find((e) => e && classifyAuthError(e).kind === 'network');
      if (offline) throw offline;
      const phoneSnap = phoneRes.data;
      const emailSnap = emailRes.data;

      if (phoneSnap && phoneSnap.length > 0) {
        setError(t('login.errors.phone_exists'));
        setLoading(false);
        return;
      }

      if (emailSnap && emailSnap.length > 0) {
        setError(t('login.errors.email_exists'));
        setLoading(false);
        return;
      }

      // Lock the auth listener in AuthContext from taking over prematurely.
      // Timestamped so AuthContext can treat it as stale and unblock itself
      // if this tab gets closed/interrupted mid-registration and the normal
      // cleanup below never runs.
      localStorage.setItem('is_registering', 'true');
      localStorage.setItem('is_registering_at', String(Date.now()));

      let user: { id: string };
      if (googleUser) {
        user = googleUser;
      } else {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: regEmail,
          password: regPassword,
          options: { data: { full_name: fullName, phone: formattedPhone } }
        });
        if (signUpError) {
          localStorage.removeItem('is_registering');
          throw signUpError;
        }
        if (!signUpData.session || !signUpData.user) {
          localStorage.removeItem('is_registering');
          throw new AuthKindError('email_confirmation_required');
        }
        user = signUpData.user;
      }

      // Create Onboarding Request in Supabase
      try {
        // First insert the user into the global users table
        const { error: userInsertError } = await supabase
          .from('users')
          .insert({
            id: user.id,
            email: regEmail,
            display_name: fullName
          });

        if (userInsertError) {
          if (userInsertError.code === '23505' || userInsertError.message?.includes('users_email_key')) {
            throw new AuthKindError('email_exists');
          }
          throw userInsertError;
        }

        // P5 (PLATFORM-01): the agreement, with the versions agreed to and the
        // time, recorded by the server against this user.
        const { error: legalError } = await supabase.rpc('accept_legal_terms', {
          p_terms_version: TERMS_VERSION,
          p_privacy_version: PRIVACY_VERSION,
        });
        if (legalError) console.error('Failed to record the terms agreement:', legalError);

        // Atomically create Tenant, Branch, and Initial Staff
        // Step 1: Create Tenant
        const { data: tenantData, error: tenantError } = await supabase
          .from('tenants')
          .insert({
            name: fullName,
            owner_email: regEmail,
            owner_uid: user.id,
            phone: formattedPhone,
            status: 'active',
            plan_id: 'free',
            inventory_strategy: 'centralized'
          })
          .select('id')
          .single();

        if (tenantError) throw tenantError;
        const tenantId = tenantData.id;

        // The referral code kept since the link was opened (lib/referralCode.ts:
        // the landing page's buttons, Google sign-up and browsing first all
        // keep it -- seen-referral-program-fix-unify-task.md). Never waits
        // on it: a failure keeps the code, reaches Sentry, and is tried again
        // at the owner's next sign-in.
        captureReferralCode(searchParams.toString());
        void recordPendingReferral(tenantId);

        // Step 2: Create initial Branch
        const { data: branchData, error: branchError } = await supabase
          .from('branches')
          .insert({
            tenant_id: tenantId,
            name: t('common.branches.main_branch'),
            location: t('login.main_area'),
            phone: formattedPhone,
            type: 'store',
            is_main: true
          })
          .select('id')
          .single();

        if (branchError) throw branchError;
        const branchId = branchData.id;

        // Step 3: Create initial Staff (Owner Placeholder)
        const { error: staffError } = await supabase
          .from('staff')
          .insert({
            tenant_id: tenantId,
            uid: user.id,
            name: fullName,
            email: regEmail,
            phone: formattedPhone,
            role: 'owner',
            status: 'active',
            branch_id: branchId,
            must_change_pin: true
          });

        if (staffError) throw staffError;

        const { error: requestInsertError } = await supabase
          .from('tailor_requests')
          .insert({
            name: fullName,
            phone: formattedPhone,
            email: regEmail,
            uid: user.id,
            tenant_id: tenantId,
            status: 'approved',
            created_at: new Date().toISOString(),
            onboarding_step: 1
          });

        if (requestInsertError) throw requestInsertError;

      } catch (err: any) {
        console.error('Registration/Tenant Creation Error:', err);
        localStorage.removeItem('is_registering');
        // NOTE: unlike the old Firebase flow, there is no client-side "delete
        // this auth user" call available here (that requires the service-role
        // key, server-side only). A partial failure here leaves an orphaned,
        // tenant-less Supabase Auth user — harmless (it just falls into the
        // "no staff/tenant/request found -> onboarding step 1" resolution
        // branch on next login) and can be swept up later by an admin task.
        throw err;
      }

      // Successfully finished all operations! Clear registration lock and refresh state
      localStorage.removeItem('is_registering');
      if (typeof window !== 'undefined') {
        (window as any).refreshAuthData?.();
      }
    } catch (err: any) {
      localStorage.removeItem('is_registering');
      console.error('Registration Error:', err);
      await showAuthError(err, () => { void register(); });
    } finally {
      setLoading(false);
    }
  };

  // The sign-in look's links: a line that draws in under them on hover and focus.
  const link = 'seen-link text-brand font-bold min-h-11 px-1';
  // Pressing «تسجيل الدخول» / «إنشاء حساب» leaves the focus where it is: leaving a field shows its error, the
  // button moved down under the pointer and the press was lost. The press itself shows every error.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    // seen-auth-page-polish-task.md: one screen tall at least. On a computer the blue panel stays put, as tall
    // as the screen, while the form's column scrolls; the policy links are the column's last line, and the
    // room under them is the cookie notice's own height while it shows (--seen-consent-h), 0 after.
    <div data-auth-page="" className="min-h-dvh grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] bg-surface-muted font-sans relative">
      <AuthHero />

      <div data-auth-column="" className="relative min-w-0 flex min-h-dvh flex-col px-6 md:px-12 pb-[calc(16px+var(--seen-consent-h,0px))]">
        <AuthTopBar />

        <main className="flex flex-1 items-center justify-center py-6 lg:pt-20 lg:pb-8">
        <div key={view} className="seen-stagger w-full max-w-md space-y-6">
          <div className="text-center lg:text-right">
            <div className="lg:hidden inline-block p-3 bg-brand/10 rounded-2xl text-brand mb-4">
              <Scissors size={28} />
            </div>
            <h1 className="text-3xl font-black text-content">
              {view === 'login' ? t('login.welcome_back') :
               view === 'register' ? t('login.create_account') :
               view === 'reset-sent' ? t('login.reset_link_sent_title') :
               t('login.forgot_password')}
            </h1>
            <p className="text-content-muted mt-2 font-medium">
              {view === 'login' ? t('login.login_desc') :
               view === 'register' ? t('login.register_desc') :
               view === 'reset-sent' ? t('login.reset_link_sent') :
               t('login.forgot_desc')}
            </p>
          </div>

          {searchParams.get('conflict') === 'true' && (
            <div
              style={{ ['--seen-rise' as string]: '-10px' }}
              className="seen-enter-rise bg-[var(--seen-warning-bg)] border border-warning/20 text-warning p-4 rounded-2xl flex items-start gap-3 text-sm font-bold"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{t('login.session_conflict_logout')}</span>
            </div>
          )}

          {error && <AuthErrorAlert error={error} help={errorHelp} loading={loading} />}

          {/* One form at a time; its parts come in one after another (.seen-stagger, keyed by the view).
              noValidate: the fields' own checks say why, in the page's language, and shake. */}
            {view === 'login' && (
              <form noValidate onSubmit={handleEmailLogin} className="space-y-4">
                <IconInput
                  {...checks.field('loginId', loginIdCheck)}
                  required
                  type="text"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={t('login.email_or_phone_placeholder')}
                  startIcon={Mail}
                  label={t('login.email_or_phone')}
                />

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center px-1">
                    <label htmlFor="login-password" className="text-sm font-black text-content-muted hover:text-content select-none">{t('login.password')}</label>
                    <button type="button" onClick={() => setView('forgot-password')} className={cn(link, 'text-sm')}>
                      {t('login.forgot_password_link')}
                    </button>
                  </div>
                  <PasswordInput
                    {...checks.field('password', passwordCheck)}
                    id="login-password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    startIcon={Lock}
                  />
                </div>

                <div className="flex items-center gap-2 px-1">
                  <input
                    type="checkbox"
                    id="remember"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-5 h-5 rounded-lg border-2 border-border accent-brand"
                  />
                  <label htmlFor="remember" className="text-sm font-bold text-content-muted cursor-pointer">{t('login.remember_me')}</label>
                </div>

                <Button type="submit" appearance="auth" loading={loading} onMouseDown={keepFocus} className="w-full text-lg">
                  {loading ? t('login.signing_in') : t('login.login_button')}
                </Button>

                <OrDivider label={t('login.or_with')} />

                <GoogleButton clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID} text="continue_with" locale={i18n.language} onCredential={handleGoogleCredentialResponse} />
                {!import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                  <p className="text-sm text-danger font-bold text-center">{t('login.google_unconfigured')}</p>
                )}

                <p className="text-center text-content-muted font-medium">
                  {t('login.no_account')}{' '}
                  <button type="button" onClick={() => setView('register')} className={link}>{t('login.create_account')}</button>
                </p>

                <div className="flex flex-col items-center">
                  <Branding className="opacity-50" />
                </div>
              </form>
            )}

            {view === 'register' && (
              <form noValidate onSubmit={handleRegister} className="space-y-4">
                {/* Google first: no name, email or password to type (seen-splash-pickers-style-groups-google-signup-task.md, phase 5). */}
                {!googleUser && import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                  <>
                    <GoogleButton clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID} text="signup_with" locale={i18n.language} onCredential={handleGoogleCredentialResponse} />
                    <OrDivider label={t('login.or')} />
                  </>
                )}
                <IconInput
                  {...checks.field('fullName', nameCheck)}
                  required
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('login.full_name')}
                  startIcon={User}
                  label={t('login.tailor_name')}
                />

                <IconInput
                  {...checks.field('regPhone', phoneCheck)}
                  required
                  type="tel"
                  autoComplete="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  onBlur={() => { checks.touch('regPhone'); setRegPhone(formatSaudiPhone(regPhone)); }}
                  placeholder="05xxxxxxxx"
                  startIcon={Phone}
                  label={t('login.phone')}
                />

                <div className="relative">
                  <IconInput
                    {...checks.field('regEmail', emailCheck)}
                    required
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="example@mail.com"
                    startIcon={Mail}
                    label={t('login.email')}
                    readOnly={!!googleUser}
                    disabled={!!googleUser}
                    className={cn(googleUser && "bg-surface-muted text-content-muted cursor-not-allowed")}
                  />
                  {googleUser && (
                    <span className="absolute top-1 left-2 text-sm font-bold text-success bg-[var(--seen-success-bg)] px-2 py-0.5 rounded-full">
                      {t('login.google_verified')}
                    </span>
                  )}
                </div>
                {googleUser && (
                  <button type="button" className="text-sm font-bold text-brand hover:underline py-1.5"
                    onClick={async () => { await leaveGoogleAccount(); setFullName(''); setRegEmail(''); setRegPhone(''); }}>
                    {t('login.use_other_email')}
                  </button>
                )}

                {!googleUser && (
                  <div>
                    <PasswordInput
                      {...checks.field('regPassword', regPasswordCheck)}
                      required
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••••"
                      startIcon={Lock}
                      label={t('login.password')}
                    />
                    {/* Strength Indicator (shared with the partner's sign-up): opens once typing starts. */}
                    <PasswordStrengthMeter password={regPassword} />
                  </div>
                )}

                <AcceptLegalCheckbox checked={acceptedLegal} onChange={setAcceptedLegal} shakeKey={checks.shakes.legal ?? 0} />

                <Button type="submit" appearance="auth" loading={loading} onMouseDown={keepFocus} className="w-full text-lg mt-2">
                  {!loading && <Send size={20} />}
                  {loading ? t('login.creating_account') : t('login.register_button')}
                </Button>

                <p className="text-center text-content-muted font-medium">
                  {t('login.have_account')}{' '}
                  <button
                    type="button"
                    onClick={async () => { await leaveGoogleAccount(); setView('login'); }}
                    className={link}
                  >
                    {t('login.login_button')}
                  </button>
                </p>
              </form>
            )}

            {view === 'forgot-password' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setLoading(true);
                  try {
                    const { error: resetError } = await supabase.auth.resetPasswordForEmail(loginId, {
                      redirectTo: `${window.location.origin}/reset-password`
                    });
                    if (resetError) throw resetError;
                    setView('reset-sent');
                  } catch (err) {
                    setError(t('login.errors.reset_failed'));
                  } finally {
                    setLoading(false);
                  }
                }}
                className="space-y-6"
              >
                <IconInput
                  appearance="auth"
                  required
                  type="email"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="example@mail.com"
                  startIcon={Mail}
                  label={t('login.email')}
                />

                <Button type="submit" appearance="auth" loading={loading} className="w-full text-lg">
                  {t('login.send_reset_link')}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setView('login')}
                  className="w-full"
                >
                  {t('login.cancel_and_back')}
                </Button>
              </form>
            )}

            {view === 'reset-sent' && (
              <div className="seen-enter-zoom text-center space-y-6 py-4">
                <div className="inline-flex items-center justify-center w-20 h-20 bg-[var(--seen-success-bg)] text-success rounded-full">
                  <CheckCircle size={40} />
                </div>
                <Button type="button" appearance="auth" onClick={() => setView('login')} className="w-full text-lg">
                  {t('login.login_button')}
                </Button>
              </div>
            )}
        </div>
        </main>

        {footer && <footer className="mt-auto pt-4">{footer}</footer>}
      </div>
    </div>
  );
}
