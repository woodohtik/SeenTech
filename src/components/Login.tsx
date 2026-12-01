import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import BuildStamp from './BuildStamp';
import { endActingSession } from '../lib/actingSession';
import { PRIVACY_VERSION, TERMS_VERSION } from '../legal/legalVersions';
import { formatSaudiPhone, validateSaudiPhone } from '../utils/phoneUtils';
import { supabase } from '../lib/supabase/client';
import {
  Scissors,
  Send,
  CheckCircle,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Phone,
  User,
  ArrowRight,
  AlertCircle,
  Globe,
  Home,
  Terminal,
  Shield,
  RotateCcw
} from 'lucide-react';
// The brand panel's animated decoration (and with it the motion library)
// loads after the form has drawn (seen-performance-first-open-login-task.md Phase 2.4).
const LoginHeroDecor = lazy(() => import('./LoginHeroDecor'));
import { cn } from '../lib/utils';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import Branding from './Branding';
import { IconInput } from './ui/IconInput';
import { Button } from './ui/Button';
import { AuthKindError, classifyAuthError, describeAuthError } from '../utils/authErrorUtils';
import { SUPPORT_EMAIL, SUPPORT_WHATSAPP } from '../constants/support';
import { openWhatsApp } from '../utils/whatsapp';
import { captureReferralCode } from '../lib/referralCode';
import { recordPendingReferral } from '../lib/referralSignup';

type ViewMode = 'login' | 'register' | 'forgot-password' | 'reset-sent';

export default function Login() {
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
  const [showPassword, setShowPassword] = useState(false);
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
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);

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

  const languages = [
    { code: 'ar', name: 'العربية', dir: 'rtl' },
    { code: 'en', name: 'English', dir: 'ltr' },
    { code: 'ur', name: 'اردو', dir: 'rtl' }
  ];

  const currentLanguage = languages.find(l => l.code === i18n.language) || languages[0];

  const changeLanguage = (code: string) => {
    i18n.changeLanguage(code);
    const dir = code === 'en' ? 'ltr' : 'rtl';
    document.documentElement.dir = dir;
    document.documentElement.lang = code;
    setIsLangMenuOpen(false);
  };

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

  const googleButtonRef = useRef<HTMLDivElement>(null);

  // Loads Google Identity Services and renders its own "Sign in with Google"
  // button into googleButtonRef. Has to be Google's real button (not a
  // custom-styled trigger) -- GIS renders it inside a cross-origin iframe,
  // which can't be clicked programmatically from our own button for
  // security reasons.
  useEffect(() => {
    if (view !== 'login') return;
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled) return;
      const google = (window as any).google;
      if (!google?.accounts?.id || !googleButtonRef.current) return;
      google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleCredentialResponse,
      });
      googleButtonRef.current.innerHTML = '';
      google.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        width: 336,
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'center',
      });
    };

    if ((window as any).google?.accounts?.id) {
      renderGoogleButton();
      return () => { cancelled = true; };
    }

    const existing = document.getElementById('google-identity-script') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', renderGoogleButton, { once: true });
      return () => { cancelled = true; };
    }

    // seen-performance-first-open-login-task.md Phase 1: fetched once the
    // form is on screen and the browser is idle, so the Google script does
    // not compete with the form's own first paint (the button area keeps its
    // space meanwhile, so nothing shifts when it appears).
    const loadScript = () => {
      if (cancelled || document.getElementById('google-identity-script')) return;
      const script = document.createElement('script');
      script.id = 'google-identity-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderGoogleButton;
      document.body.appendChild(script);
    };
    const idle = (window as any).requestIdleCallback as ((cb: () => void, opts?: { timeout: number }) => number) | undefined;
    const handle = idle ? idle(loadScript, { timeout: 1500 }) : window.setTimeout(loadScript, 300);

    return () => {
      cancelled = true;
      if (idle) (window as any).cancelIdleCallback?.(handle); else window.clearTimeout(handle);
    };
  }, [view, handleGoogleCredentialResponse]);

  // Phone Formatting Logic
  const validatePhone = (phone: string) => {
    return validateSaudiPhone(phone);
  };

  // Password Strength Logic
  const isAcceptablePassword = (pass: string) => pass.length >= 8 && /\p{L}/u.test(pass) && /[0-9]/.test(pass);

  const getPasswordStrength = (pass: string) => {
    if (!pass) return 0;
    let strength = 0;
    if (pass.length >= 8) strength += 1;
    if (/[A-Z]/.test(pass)) strength += 1;
    if (/[0-9]/.test(pass)) strength += 1;
    if (/[^A-Za-z0-9]/.test(pass)) strength += 1;
    return strength;
  };

  const strength = getPasswordStrength(regPassword);
  const strengthLabels = [
    t('login.strength.weak'),
    t('login.strength.medium'),
    t('login.strength.good'),
    t('login.strength.strong')
  ];
  const strengthColors = ['bg-danger', 'bg-warning', 'bg-brand', 'bg-success'];

  const contactSupport = (code: string) => {
    const message = t('login.error_help.support_message', { code });
    if (SUPPORT_WHATSAPP) {
      openWhatsApp({ phone: SUPPORT_WHATSAPP, message, kind: 'internal' });
      return;
    }
    const subject = t('login.error_help.support_subject', { code });
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  };

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <div className="min-h-screen flex bg-surface-muted font-sans relative">
      {/* Top Bar: Back to Landing Page & Language Switcher */}
      <div className="absolute top-4 left-4 right-4 z-50 flex items-center justify-between pointer-events-none">
        <button
          onClick={() => navigate('/')}
          title={t('login.back_to_landing')}
          aria-label={t('login.back_to_landing')}
          className="pointer-events-auto p-3 bg-surface hover:bg-brand border border-border hover:border-brand rounded-2xl shadow-sm hover:shadow-md transition-all duration-300 text-content hover:text-white cursor-pointer group flex items-center justify-center active:scale-95"
        >
          <Home size={20} className="transition-all duration-300 group-hover:scale-110 text-current" />
        </button>

        <div className="pointer-events-auto relative">
          <button
            onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
            className="flex items-center gap-2 bg-surface px-4 py-2 rounded-xl shadow-sm border border-border hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <Globe size={18} className="text-brand" />
            <span className="text-sm font-bold text-content">{currentLanguage.name}</span>
          </button>

          {isLangMenuOpen && (
              <div
                className="seen-enter-rise absolute top-full mt-2 right-0 bg-surface rounded-xl shadow-xl border border-border overflow-hidden min-w-[140px]"
              >
                {languages.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => changeLanguage(lang.code)}
                    className={cn(
                      "w-full text-right px-4 py-3 text-sm font-medium hover:bg-surface-muted transition-colors flex items-center justify-between",
                      i18n.language === lang.code ? "text-brand bg-brand/5" : "text-content-muted"
                    )}
                  >
                    <span>{lang.name}</span>
                    {i18n.language === lang.code && <div className="w-1.5 h-1.5 rounded-full bg-brand" />}
                  </button>
                ))}
              </div>
            )}
        </div>
      </div>

      {/* Left Side - Visual: solid brand color + floating icons naming the
          actual businesses سين serves (tailoring, clothing, upholstery).
          A dashed "stitch" path connects the three -- a literal nod to
          tailoring (a running stitch) that also visually ties them into one
          motif instead of three unrelated floating badges. Its two straight
          legs (15,15)-(84,21) and (15,15)-(21,84), in viewBox percent, sit
          near the panel's top/left edges matching the badges below; the
          third leg is bowed out toward the bottom-right corner (control
          point 95,95) specifically so it doesn't cut across the centered
          title/subtitle text. Keep in sync if a badge's position changes. */}
      <div className="hidden lg:flex lg:w-1/2 bg-brand p-12 items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full -translate-x-1/2 -translate-y-1/2 blur-3xl" />
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full translate-x-1/2 translate-y-1/2 blur-3xl" />
        </div>

        <Suspense fallback={null}>
          <LoginHeroDecor />
        </Suspense>

        <div className="relative z-10 text-white max-w-lg text-center">
          <h1 className="text-4xl font-black mb-4 leading-tight">{t('login.title')}</h1>
          <p className="text-lg text-white/85 font-medium leading-relaxed">
            {t('login.subtitle')}
          </p>
        </div>
      </div>

      {/* Right Side - Forms */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 md:p-12">
        <div
          className="seen-enter-slide w-full max-w-md space-y-8"
        >
          <div className="text-center lg:text-right">
            <div className="lg:hidden inline-block p-4 bg-brand/10 rounded-2xl text-brand mb-6">
              <Scissors size={32} />
            </div>
            <h2 className="text-3xl font-black text-content">
              {view === 'login' ? t('login.welcome_back') :
               view === 'register' ? t('login.create_account') :
               view === 'reset-sent' ? t('login.reset_link_sent_title') :
               t('login.forgot_password')}
            </h2>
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

          {error && (
            <div
              role="alert"
              aria-live="polite"
              style={{ ['--seen-rise' as string]: '-10px' }}
              className="seen-enter-rise bg-[var(--seen-danger-bg)] border border-danger/20 text-danger p-4 rounded-2xl flex items-start gap-3 text-sm font-bold"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-3">
                <p className="leading-relaxed">{error}</p>
                {errorHelp && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {errorHelp.retry && (
                      <button
                        type="button"
                        onClick={errorHelp.retry}
                        disabled={loading}
                        className="inline-flex min-h-11 items-center gap-2 rounded-[8px] bg-danger px-4 text-white transition-opacity disabled:opacity-60"
                      >
                        <RotateCcw size={16} aria-hidden="true" />
                        {t('login.error_help.retry')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => contactSupport(errorHelp.code)}
                      className="min-h-11 underline underline-offset-4"
                    >
                      {t('login.error_help.contact_support')}
                    </button>
                    <span className="ms-auto text-sm font-medium text-content-muted">
                      {t('login.error_help.code', { code: errorHelp.code })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* One form at a time; each enters with a CSS animation (it used to fade
              out first through motion's AnimatePresence -- Phase 2.4). */}
            {view === 'login' && (
              <form
                key="login"
                onSubmit={handleEmailLogin}
                className="seen-enter-rise space-y-5"
              >
                <IconInput
                  required
                  type="text"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={t('login.email_or_phone_placeholder')}
                  startIcon={Mail}
                  label={t('login.email_or_phone')}
                  wrapperClassName="h-11"
                />

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center px-1">
                    <label className="text-sm font-black text-content-muted hover:text-content select-none">{t('login.password')}</label>
                    <button
                      type="button"
                      onClick={() => setView('forgot-password')}
                      className="text-sm font-bold text-brand hover:underline"
                    >
                      {t('login.forgot_password_link')}
                    </button>
                  </div>
                  <IconInput
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    startIcon={Lock}
                    wrapperClassName="h-11"
                    endIcon={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-content-muted hover:text-content flex items-center justify-center p-1 focus:outline-none"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    }
                  />
                </div>

                <div className="flex items-center gap-2 px-1">
                  <input
                    type="checkbox"
                    id="remember"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-5 h-5 rounded-lg border-2 border-border text-brand focus:ring-brand"
                  />
                  <label htmlFor="remember" className="text-sm font-bold text-content-muted cursor-pointer">{t('login.remember_me')}</label>
                </div>

                <Button type="submit" loading={loading} className="w-full h-14 text-lg">
                  {t('login.login_button')}
                </Button>

                <div className="relative py-4">
                  <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border"></div></div>
                  <div className="relative flex justify-center text-sm uppercase"><span className="bg-surface-muted px-2 text-content-muted font-bold">{t('login.or_with')}</span></div>
                </div>

                <div ref={googleButtonRef} className="w-full flex justify-center" />
                {!import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                  <p className="text-sm text-danger font-bold text-center">{t('login.google_unconfigured')}</p>
                )}

                <p className="text-center text-content-muted font-medium">
                  {t('login.no_account')}{' '}
                  <button type="button" onClick={() => setView('register')} className="text-brand font-bold hover:underline">{t('login.create_account')}</button>
                </p>

                <div className="pt-4 flex flex-col items-center gap-3">
                  <Branding className="opacity-50 mt-1" />
                </div>
              </form>
            )}

            {view === 'register' && (
              <form
                key="register"
                onSubmit={handleRegister}
                className="seen-enter-rise space-y-4"
              >
                <IconInput
                  required
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('login.full_name')}
                  startIcon={User}
                  label={t('login.tailor_name')}
                  wrapperClassName="h-11"
                />

                <IconInput
                  required
                  type="tel"
                  autoComplete="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  onBlur={() => setRegPhone(formatSaudiPhone(regPhone))}
                  placeholder="05xxxxxxxx"
                  startIcon={Phone}
                  label={t('login.phone')}
                  wrapperClassName="h-11"
                />

                <div className="relative">
                  <IconInput
                    required
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="example@mail.com"
                    startIcon={Mail}
                    label={t('login.email')}
                    wrapperClassName="h-11"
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

                {!googleUser && (
                  <>
                    <IconInput
                      required
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••••"
                      startIcon={Lock}
                      label={t('login.password')}
                      wrapperClassName="h-11"
                      endIcon={
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="text-content-muted hover:text-content flex items-center justify-center p-1 focus:outline-none"
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      }
                    />
                    {/* Strength Indicator */}
                    <div className="px-1 pt-2">
                      <div className="flex justify-between text-sm font-bold mb-1">
                        <span className="text-content-muted uppercase">{t('login.password_strength')}</span>
                        <span className={cn("uppercase", strength > 0 ? "text-brand" : "text-content-muted")}>
                          {regPassword ? strengthLabels[strength - 1] : ''}
                        </span>
                      </div>
                      <div className="flex gap-1 h-1">
                        {[1, 2, 3, 4].map((i) => (
                          <div
                            key={i}
                            className={cn(
                              "flex-1 rounded-full transition-all duration-500",
                              strength >= i ? strengthColors[strength - 1] : "bg-surface-muted"
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <label className="flex items-start gap-3 text-sm font-bold text-content mt-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedLegal}
                    onChange={(e) => setAcceptedLegal(e.target.checked)}
                    className="mt-1 w-5 h-5 shrink-0 accent-brand"
                    required
                  />
                  <span>
                    {t('login.accept_terms_prefix')}{' '}
                    <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-brand underline">{t('login.terms_link')}</a>
                    {' '}{t('login.accept_terms_and')}{' '}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-brand underline">{t('login.privacy_link')}</a>
                  </span>
                </label>

                <Button type="submit" loading={loading} className="w-full h-14 text-lg mt-4">
                  {!loading && <Send size={20} />}
                  {t('login.register_button')}
                </Button>

                <p className="text-center text-content-muted font-medium">
                  {t('login.have_account')}{' '}
                  <button
                    type="button"
                    onClick={async () => {
                      localStorage.removeItem('is_registering');
                      setGoogleUser(null);
                      try {
                        // S-35 (audit 2026-11-22): the PIN session ends with the sign-in, on the server too.
                        await endActingSession();
                        await supabase.auth.signOut();
                      } catch (e) {
                        console.error(e);
                      }
                      setView('login');
                    }}
                    className="text-brand font-bold hover:underline"
                  >
                    {t('login.login_button')}
                  </button>
                </p>
              </form>
            )}

            {view === 'forgot-password' && (
              <form
                key="forgot"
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
                className="seen-enter-rise space-y-6"
              >
                <IconInput
                  required
                  type="email"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="example@mail.com"
                  startIcon={Mail}
                  label={t('login.email')}
                  wrapperClassName="h-11"
                />

                <Button type="submit" loading={loading} className="w-full h-14 text-lg">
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
              <div
                key="reset-sent"
                className="seen-enter-zoom text-center space-y-6 py-4"
              >
                <div className="inline-flex items-center justify-center w-20 h-20 bg-[var(--seen-success-bg)] text-success rounded-full">
                  <CheckCircle size={40} />
                </div>
                <Button type="button" onClick={() => setView('login')} className="w-full h-14 text-lg">
                  {t('login.login_button')}
                </Button>
              </div>
            )}
        </div>
      </div>
      <BuildStamp className="absolute bottom-2 inset-x-0 text-center pointer-events-none" />
    </div>
  );
}
