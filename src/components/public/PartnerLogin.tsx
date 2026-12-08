import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Handshake, Lock, Mail, Phone, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { supabase } from '../../lib/supabase/client';
import { acceptPartnerLegalTerms, ensurePartnerReferralCode, registerReferralPartner } from '../../services/partnerReferralService';
import { getAuthErrorMessage } from '../../utils/authErrorUtils';
import { isAcceptablePassword } from '../../lib/passwordRules';
import { IconInput } from '../ui/IconInput';
import { Button } from '../ui/Button';
import { PasswordStrengthMeter } from '../auth/PasswordStrengthMeter';
import { AcceptLegalCheckbox } from '../auth/AcceptLegalCheckbox';
import BusinessFooter from './BusinessFooter';
import ConsentBanner from './ConsentBanner';

type ViewMode = 'login' | 'register';

/**
 * The referral partner's sign-in and sign-up (/partner/login). Since
 * seen-referral-program-fix-unify-task.md, phase 4: the shop owner's own
 * pieces -- the same fields (ui/IconInput), button, password rule
 * (lib/passwordRules: 8+, letters and digits) and strength meter, and the
 * required terms and privacy box -- in the system's colours; only the
 * words beside them are the partner's.
 */
export default function PartnerLogin() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [view, setView] = useState<ViewMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  const switchTo = (next: ViewMode) => { setView(next); setError(null); };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) throw signInErr;
      // A shop owner's or staff account resolves as a shop, never a partner
      // (the Review Focus of the partner accounts): say so plainly rather
      // than bouncing back to this page.
      const uid = signInData.user?.id;
      const { data: partnerRow } = uid
        ? await supabase.from('referral_partners').select('id').eq('uid', uid).maybeSingle()
        : { data: null };
      if (!partnerRow) {
        setError(t('partner_login.errors.not_a_partner_account'));
        return;
      }
      (window as any).refreshAuthData?.();
      navigate('/partner/referrals');
    } catch (err: any) {
      // Never the error's own text (seen-friendly-errors-everywhere-task.md).
      setError(err?.message?.includes('Invalid login credentials')
        ? t('partner_login.errors.invalid_credentials')
        : getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    // The shop owner's rule, the auth server's own (P6 / SECURITY-17).
    if (!isAcceptablePassword(password)) {
      setError(t('login.errors.weak_password'));
      return;
    }
    if (!acceptedLegal) {
      setError(t('login.errors.accept_terms_required'));
      return;
    }
    setLoading(true);
    localStorage.setItem('is_registering', 'true');
    localStorage.setItem('is_registering_at', String(Date.now()));
    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, phone } },
      });
      if (signUpError) throw signUpError;
      if (!signUpData.user) throw new Error(t('partner_login.errors.unknown'));

      let partnerId: string;
      try {
        partnerId = await registerReferralPartner(name, email, phone || null);
      } catch (regErr: any) {
        if (regErr?.code === '23505') {
          throw new Error(
            regErr.message?.includes('phone')
              ? t('partner_login.errors.phone_exists')
              : t('partner_login.errors.email_exists')
          );
        }
        throw regErr;
      }
      // The box was ticked (checked above): the versions agreed to are recorded on the partner's row.
      await acceptPartnerLegalTerms().catch((legalError) => console.error('Failed to record the partner terms agreement:', legalError));
      await ensurePartnerReferralCode(partnerId).catch(() => {});

      localStorage.removeItem('is_registering');
      (window as any).refreshAuthData?.();
      navigate('/partner/referrals');
    } catch (err: any) {
      localStorage.removeItem('is_registering');
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const eye = (
    <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={t('common.show_password')} aria-pressed={showPassword}
      className="w-6 h-6 text-content-muted hover:text-content flex items-center justify-center focus:outline-none">
      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );

  return (
    <div className="min-h-screen bg-surface-muted flex flex-col items-center justify-center px-4 py-8">
      <div className="@container w-full max-w-md">
        <Button type="button" variant="secondary" onClick={() => navigate('/')} className="mb-4">
          <ArrowRight size={18} className="rtl:rotate-0 ltr:rotate-180" aria-hidden="true" />
          {t('partner_login.back_to_landing')}
        </Button>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm @min-[400px]:p-8">
          <div className="mb-4 inline-flex items-center gap-2 text-base font-bold text-content-muted">
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-surface-muted text-brand"><Handshake size={18} aria-hidden="true" /></span>
            {t('partner_login.title')}
          </div>
          <h1 className="font-heading text-2xl font-extrabold text-content">
            {view === 'login' ? t('partner_login.subtitle_login') : t('partner_login.subtitle_register')}
          </h1>
          <p className="mt-2 mb-6 text-base text-content-muted">
            {view === 'login' ? t('partner_login.lead_login', 'تابع رابطك ومكافآتك من هنا.') : t('partner_login.lead_register', 'بريدك وجوالك، وابدأ بمشاركة رابطك فوراً.')}
          </p>

          {error && <p role="alert" className="mb-4 rounded-xl border border-danger/20 bg-[var(--seen-danger-bg)] p-3 text-sm font-bold text-danger">{error}</p>}

          {view === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <IconInput required type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="example@mail.com" startIcon={Mail} label={t('partner_login.email')} wrapperClassName="h-11" dir="ltr" />
              <IconInput required type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" startIcon={Lock} label={t('partner_login.password')}
                wrapperClassName="h-11" endIcon={eye} />
              <Button type="submit" loading={loading} className="h-14 w-full text-lg">
                {loading ? t('referral_dashboard.loading') : t('partner_login.login_button')}
              </Button>
              <p className="text-center text-base text-content-muted">
                {t('partner_login.no_account')}{' '}
                <button type="button" onClick={() => switchTo('register')} className="min-h-11 font-bold text-brand">{t('partner_login.create_account')}</button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4" noValidate>
              <IconInput required type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)}
                placeholder={t('partner_login.name')} startIcon={User} label={t('partner_login.name')} wrapperClassName="h-11" />
              <IconInput required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="example@mail.com" startIcon={Mail} label={t('partner_login.email')} wrapperClassName="h-11" dir="ltr" />
              <IconInput type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
                placeholder="05xxxxxxxx" startIcon={Phone} label={t('partner_login.phone')} wrapperClassName="h-11" dir="ltr" />
              <div>
                <IconInput required type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" startIcon={Lock} label={t('partner_login.password')}
                  wrapperClassName="h-11" endIcon={eye} />
                <PasswordStrengthMeter password={password} />
              </div>
              <AcceptLegalCheckbox checked={acceptedLegal} onChange={setAcceptedLegal} variant="partner" />
              <Button type="submit" loading={loading} className="h-14 w-full text-lg">
                {loading ? t('referral_dashboard.sending') : t('partner_login.register_button')}
              </Button>
              <p className="text-center text-base text-content-muted">
                {t('partner_login.have_account')}{' '}
                <button type="button" onClick={() => switchTo('login')} className="min-h-11 font-bold text-brand">{t('partner_login.login_button')}</button>
              </p>
            </form>
          )}
        </div>
      </div>
      <BusinessFooter compact newTab />
      <ConsentBanner />
    </div>
  );
}
