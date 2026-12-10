import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { Settings, Globe, Database, Save, AlertCircle, Zap, Ban, Shield, ShieldCheck, Server, Activity, X, Gift, Building2 } from 'lucide-react';
import BuildStamp from './BuildStamp';
import { cn } from '../lib/utils';
import { IconInput } from './ui/IconInput';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { logAdminAction } from '../services/adminActionLog';
import TwoFactorSetup from './TwoFactorSetup';
import { getBankTransferSettings, EMPTY_BANK_TRANSFER_SETTINGS } from '../services/bankTransferService';

import { isRtlLang } from '../lib/direction';
import { useToast } from '../contexts/ToastContext';
import { logError } from '../lib/logger';

export default function SaaSSystemSettings() {
  const { t, i18n } = useTranslation();
  const { success: toastSuccess, error: toastError } = useToast();
  const isRtl = isRtlLang(i18n.language);
  const { user: currentAuthUser, dbUser } = useAuth();
  const [sentryTestBusy, setSentryTestBusy] = useState(false);
  const [brandingSettings, setBrandingSettings] = useState({
    websiteUrl: '',
    companyName: 'Seen'
  });
  const [platformSettings, setPlatformSettings] = useState({
    trialDays: 14,
    allowRegistrations: true
  });
  const [referralSettings, setReferralSettings] = useState({
    enabled: true,
    rewardPerReferral: 300,
    minWithdrawal: 1000
  });
  const [bankTransferSettings, setBankTransferSettings] = useState(EMPTY_BANK_TRANSFER_SETTINGS);
  const [isSavingBranding, setIsSavingBranding] = useState(false);
  const [isSavingPlatform, setIsSavingPlatform] = useState(false);
  const [isSavingReferral, setIsSavingReferral] = useState(false);
  const [isSavingBankTransfer, setIsSavingBankTransfer] = useState(false);
  const [userRole, setUserRole] = useState<string>('');
  useEffect(() => {
    const fetchData = async () => {
      const { data: brandingData } = await supabase
        .from('saas_settings')
        .select('*')
        .eq('key', 'branding')
        .maybeSingle();
      
      if (brandingData && brandingData.value) {
        setBrandingSettings({
          websiteUrl: brandingData.value.websiteUrl || '',
          companyName: brandingData.value.companyName || 'Seen'
        });
      }

      const { data: platformData } = await supabase
        .from('saas_settings')
        .select('*')
        .eq('key', 'platform')
        .maybeSingle();
      
      if (platformData && platformData.value) {
        setPlatformSettings({
          trialDays: platformData.value.trialDays || 14,
          allowRegistrations: platformData.value.allowRegistrations !== false
        });
      }

      const { data: referralData } = await supabase
        .from('saas_settings')
        .select('*')
        .eq('key', 'referral_program')
        .maybeSingle();

      if (referralData && referralData.value) {
        setReferralSettings({
          enabled: referralData.value.enabled !== false,
          rewardPerReferral: referralData.value.rewardPerReferral || 300,
          minWithdrawal: referralData.value.minWithdrawal || 1000
        });
      }

      setBankTransferSettings((await getBankTransferSettings()) ?? EMPTY_BANK_TRANSFER_SETTINGS);

      const { data: saasUserData } = await supabase
        .from('saas_users')
        .select('*')
        .eq('uid', currentAuthUser?.id)
        .maybeSingle();
      
      if (saasUserData) {
        setUserRole(saasUserData.role);
      }
    };
    fetchData();
  }, []);

  // seen-superadmin-audit-2026-12-10-task.md, phase 2 item 6: to the one
  // security log, with its own columns only (target_tenant_id and type made
  // every one of these lines fail before).
  const logAuditAction = (action: 'update_branding' | 'update_platform' | 'update_referral_program' | 'update_bank_transfer', details: string) =>
    logAdminAction(action, details);

  const handleSaveBranding = async () => {
    setIsSavingBranding(true);
    try {
      const { error } = await supabase
        .from('saas_settings')
        .upsert({
          key: 'branding',
          value: brandingSettings,
          updated_at: new Date().toISOString(),
          updated_by: currentAuthUser?.id
        }, { onConflict: 'key' });

      if (error) throw error;

      toastSuccess(t('saas.branding_saved_success'));
      await logAuditAction('update_branding', `Updated branding to ${brandingSettings.companyName}`);
    } catch (error) {
      console.error('Error saving branding settings:', error);
      toastError(t('saas.settings_save_error'));
    } finally {
      setIsSavingBranding(false);
    }
  };

  const handleSavePlatform = async () => {
    setIsSavingPlatform(true);
    try {
      const { error } = await supabase
        .from('saas_settings')
        .upsert({
          key: 'platform',
          value: platformSettings,
          updated_at: new Date().toISOString(),
          updated_by: currentAuthUser?.id
        }, { onConflict: 'key' });

      if (error) throw error;

      toastSuccess(t('saas.platform_settings_saved_success'));
      await logAuditAction('update_platform', `Updated platform settings. Trial: ${platformSettings.trialDays}`);
    } catch (error) {
      console.error('Error saving platform settings:', error);
      toastError(t('saas.settings_save_error'));
    } finally {
      setIsSavingPlatform(false);
    }
  };

  const handleSaveReferral = async () => {
    setIsSavingReferral(true);
    try {
      const { error } = await supabase
        .from('saas_settings')
        .upsert({
          key: 'referral_program',
          value: referralSettings,
          updated_at: new Date().toISOString(),
          updated_by: currentAuthUser?.id
        }, { onConflict: 'key' });

      if (error) throw error;

      toastSuccess(t('saas.referral_settings_saved_success', 'تم حفظ إعدادات برنامج الإحالة'));
      await logAuditAction('update_referral_program', `Updated referral program. Enabled: ${referralSettings.enabled}, Reward: ${referralSettings.rewardPerReferral}, Min withdrawal: ${referralSettings.minWithdrawal}`);
    } catch (error) {
      console.error('Error saving referral settings:', error);
      toastError(t('saas.settings_save_error'));
    } finally {
      setIsSavingReferral(false);
    }
  };

  const handleSaveBankTransfer = async () => {
    setIsSavingBankTransfer(true);
    try {
      const { error } = await supabase
        .from('saas_settings')
        .upsert({
          key: 'bank_transfer',
          value: bankTransferSettings,
          updated_at: new Date().toISOString(),
          updated_by: currentAuthUser?.id
        }, { onConflict: 'key' });

      if (error) throw error;

      toastSuccess(t('saas.bank_transfer_saved_success', 'تم حفظ تفاصيل التحويل البنكي'));
      await logAuditAction('update_bank_transfer', `Updated bank transfer details: ${bankTransferSettings.bankName}`);
    } catch (error) {
      console.error('Error saving bank transfer settings:', error);
      toastError(t('saas.settings_save_error'));
    } finally {
      setIsSavingBankTransfer(false);
    }
  };

  // seen-sentry-setup-task.md 8: one test error from the browser and one from
  // the server, to see them arrive in Sentry (original file and line, the
  // environment, the release, the shop's id; no token in the link).
  const sendSentryTest = async () => {
    if (dbUser?.role !== 'super_admin') {
      toastError(t('saas.unauthorized_action'));
      return;
    }
    setSentryTestBusy(true);
    try {
      const browserEvent = logError(new Error('Sentry test error (browser)'), { source: 'sentry-test' });
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/super-admin/sentry-test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session?.access_token || ''}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error('sentry test route failed'), { status: res.status });
      toastSuccess(t('saas.sentry_test_sent', { browser: browserEvent ?? '—', server: body?.eventId ?? '—' }));
    } catch (error) {
      toastError(error);
    } finally {
      setSentryTestBusy(false);
    }
  };

  return (
    <div className="space-y-8 font-sans" dir={isRtl ? 'rtl' : 'ltr'}>
      <div>
        <h2 className="text-3xl font-black text-content">{t('common.system_settings')}</h2>
        <p className="text-content-muted font-bold mt-1">{t('common.system_settings_subtitle')}</p>
      </div>

      {/* Role Information Banner */}
      <div className="bg-brand/5 p-6 rounded-2xl border border-brand/10 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-brand text-white rounded-2xl flex items-center justify-center">
            <Shield size={24} />
          </div>
          <div>
            <h4 className="text-brand font-black">{t('common.user_permissions')}</h4>
            <p className="text-brand/80 text-sm font-medium">
              {t('common.logged_in_as')}: <span className="font-black">{t(`saas.console.roles.${userRole || 'super_admin'}`)}</span>
            </p>
          </div>
        </div>
        {userRole === 'support_tech' && (
          <span className="px-4 py-2 bg-[var(--seen-warning-bg)] text-warning rounded-xl text-sm font-black">
            {t('common.support_mode')}
          </span>
        )}
      </div>

      <TwoFactorSetup />

      <div className="grid grid-cols-1 main-900:grid-cols-3 gap-8">
        {/* System Health */}
        <div className="bg-surface p-8 rounded-2xl border border-border shadow-sm">
          <h3 className="text-xl font-black text-content mb-3 flex items-center gap-2">
            <ShieldCheck className="text-brand" size={24} />
            {t('saas.console.system.checks_title')}
          </h3>
          <p className="text-sm font-bold text-content-muted">{t('saas.console.system.checks_note')}</p>
          <button
            type="button"
            onClick={sendSentryTest}
            disabled={sentryTestBusy}
            className="mt-8 w-full min-h-11 rounded-xl border border-border text-sm font-bold text-content hover:bg-surface-muted disabled:opacity-50"
          >
            {sentryTestBusy ? t('common.saving') : t('saas.sentry_test_button')}
          </button>
        </div>

        <div className="main-900:col-span-2 space-y-8">
          <div className="bg-surface p-8 rounded-2xl border border-border shadow-sm">
            <h3 className="text-xl font-black text-content mb-8 flex items-center gap-2">
              <Globe className="text-brand" size={24} />
              {t('common.branding_settings')}
            </h3>
            
            <div className="grid grid-cols-1 main-720:grid-cols-2 gap-8">
              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('common.company_name')}</label>
                <IconInput 
                  type="text"
                  value={brandingSettings.companyName}
                  onChange={(e) => setBrandingSettings(prev => ({ ...prev, companyName: e.target.value }))}
                  placeholder="Seen"
                  className="bg-surface-muted"
                />
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('common.website_url')}</label>
                <IconInput 
                  type="url"
                  value={brandingSettings.websiteUrl}
                  onChange={(e) => setBrandingSettings(prev => ({ ...prev, websiteUrl: e.target.value }))}
                  placeholder="https://example.com"
                  startIcon={Globe}
                  className="bg-surface-muted"
                />
              </div>
            </div>

            <div className="mt-8 flex justify-end">
              <button
                disabled={isSavingBranding || userRole === 'support_tech'}
                onClick={handleSaveBranding}
                className="flex items-center gap-2 px-8 py-4 bg-brand text-white rounded-2xl font-black hover:bg-brand/90 disabled:opacity-50 transition-all shadow-lg shadow-brand/10"
              >
                {isSavingBranding ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Save size={20} />
                )}
                <span>{t('common.save')}</span>
              </button>
            </div>
          </div>

          <div className="bg-surface p-8 rounded-2xl border border-border shadow-sm">
            <h3 className="text-xl font-black text-content mb-8 flex items-center gap-2">
              <Settings className="text-brand" size={24} />
              {t('saas.core_platform_settings', 'إعدادات المنصة الأساسية')}
            </h3>
            
            <div className="grid grid-cols-1 main-720:grid-cols-2 gap-8">
              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('saas.trial_duration_days', 'مدة التجربة المجانية (أيام)')}</label>
                <IconInput 
                  type="number"
                  min="0"
                  max="90"
                  value={platformSettings.trialDays}
                  onChange={(e) => setPlatformSettings(prev => ({ ...prev, trialDays: Number(e.target.value) }))}
                  startIcon={Settings}
                  className="bg-surface-muted"
                />
              </div>

              <div className="space-y-4 flex flex-col justify-end">
                 <label className="flex items-center justify-between p-4 bg-surface-muted rounded-2xl cursor-pointer hover:ring-2 hover:ring-brand/50 transition-all h-[56px]">
                  <span className="text-sm font-black text-content">{t('saas.allow_self_serve_registrations', 'السماح بتسجيل مشتركين جدد (Self-Serve)')}</span>
                  <input 
                    type="checkbox"
                    checked={platformSettings.allowRegistrations}
                    onChange={(e) => setPlatformSettings(prev => ({ ...prev, allowRegistrations: e.target.checked }))}
                    className="w-5 h-5 accent-brand"
                  />
                </label>
              </div>
            </div>

            <div className="mt-8 flex justify-end">
              <button
                disabled={isSavingPlatform || userRole === 'support_tech'}
                onClick={handleSavePlatform}
                className="flex items-center gap-2 px-8 py-4 bg-brand text-white rounded-2xl font-black hover:bg-brand/90 disabled:opacity-50 transition-all shadow-lg shadow-brand/10"
              >
                {isSavingPlatform ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Save size={20} />
                )}
                <span>{t('common.save_changes', 'حفظ التعديلات')}</span>
              </button>
            </div>
          </div>

          <div className="bg-surface p-8 rounded-2xl border border-border shadow-sm">
            <h3 className="text-xl font-black text-content mb-8 flex items-center gap-2">
              <Gift className="text-brand" size={24} />
              {t('saas.referral_program_settings', 'إعدادات برنامج الإحالة')}
            </h3>

            <div className="grid grid-cols-1 main-720:grid-cols-3 gap-8">
              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('saas.referral_reward_per_referral', 'العمولة لكل إحالة (ر.س)')}</label>
                <IconInput
                  type="number"
                  min="0"
                  value={referralSettings.rewardPerReferral}
                  onChange={(e) => setReferralSettings(prev => ({ ...prev, rewardPerReferral: Number(e.target.value) }))}
                  startIcon={Gift}
                  className="bg-surface-muted"
                />
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('saas.referral_min_withdrawal', 'الحد الأدنى للسحب (ر.س)')}</label>
                <IconInput
                  type="number"
                  min="0"
                  value={referralSettings.minWithdrawal}
                  onChange={(e) => setReferralSettings(prev => ({ ...prev, minWithdrawal: Number(e.target.value) }))}
                  startIcon={Gift}
                  className="bg-surface-muted"
                />
              </div>

              <div className="space-y-4 flex flex-col justify-end">
                <label className="flex items-center justify-between p-4 bg-surface-muted rounded-2xl cursor-pointer hover:ring-2 hover:ring-brand/50 transition-all h-[56px]">
                  <span className="text-sm font-black text-content">{t('saas.referral_program_enabled', 'تفعيل برنامج الإحالة')}</span>
                  <input
                    type="checkbox"
                    checked={referralSettings.enabled}
                    onChange={(e) => setReferralSettings(prev => ({ ...prev, enabled: e.target.checked }))}
                    className="w-5 h-5 accent-brand"
                  />
                </label>
              </div>
            </div>

            <p className="text-sm text-content-muted font-bold mt-4">
              {t('saas.referral_disabled_hint', 'عند التعطيل: تتوقف إحالات جديدة عن التسجيل فقط -- أرصدة التجار المكتسبة فعلاً تبقى قابلة للسحب كالمعتاد.')}
            </p>

            <div className="mt-8 flex justify-end">
              <button
                disabled={isSavingReferral || userRole === 'support_tech'}
                onClick={handleSaveReferral}
                className="flex items-center gap-2 px-8 py-4 bg-brand text-white rounded-2xl font-black hover:bg-brand/90 disabled:opacity-50 transition-all shadow-lg shadow-brand/10"
              >
                {isSavingReferral ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Save size={20} />
                )}
                <span>{t('common.save_changes', 'حفظ التعديلات')}</span>
              </button>
            </div>
          </div>

          <div className="bg-surface p-8 rounded-2xl border border-border shadow-sm">
            <h3 className="text-xl font-black text-content mb-8 flex items-center gap-2">
              <Building2 className="text-brand" size={24} />
              {t('saas.bank_transfer_settings', 'تفاصيل التحويل البنكي')}
            </h3>

            <p className="text-sm text-content-muted font-bold mb-6 -mt-4">
              {t('saas.bank_transfer_hint', 'هذه البيانات هي ما يراه التاجر عند اختيار الدفع بالتحويل البنكي في شاشة الفوترة.')}
            </p>

            <div className="grid grid-cols-1 main-720:grid-cols-3 gap-8">
              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('saas.bank_transfer_bank_name', 'اسم البنك')}</label>
                <IconInput
                  type="text"
                  value={bankTransferSettings.bankName}
                  onChange={(e) => setBankTransferSettings(prev => ({ ...prev, bankName: e.target.value }))}
                  startIcon={Building2}
                  className="bg-surface-muted"
                />
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('saas.bank_transfer_account_holder', 'اسم المستفيد')}</label>
                <IconInput
                  type="text"
                  value={bankTransferSettings.accountHolder}
                  onChange={(e) => setBankTransferSettings(prev => ({ ...prev, accountHolder: e.target.value }))}
                  startIcon={Building2}
                  className="bg-surface-muted"
                />
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-black text-content-muted">{t('saas.bank_transfer_iban', 'رقم الآيبان (IBAN)')}</label>
                <IconInput
                  type="text"
                  value={bankTransferSettings.iban}
                  onChange={(e) => setBankTransferSettings(prev => ({ ...prev, iban: e.target.value.toUpperCase() }))}
                  startIcon={Building2}
                  className="bg-surface-muted dir-ltr"
                />
              </div>
            </div>

            <div className="mt-8 flex justify-end">
              <button
                disabled={isSavingBankTransfer || userRole === 'support_tech'}
                onClick={handleSaveBankTransfer}
                className="flex items-center gap-2 px-8 py-4 bg-brand text-white rounded-2xl font-black hover:bg-brand/90 disabled:opacity-50 transition-all shadow-lg shadow-brand/10"
              >
                {isSavingBankTransfer ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Save size={20} />
                )}
                <span>{t('common.save_changes', 'حفظ التعديلات')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* seen-superadmin-audit-2026-12-10-task.md, phase 2 item 12: roles live on their own page. */}
      <div className="bg-surface p-6 rounded-2xl border border-border flex flex-col main-640:flex-row main-640:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-black text-content">{t('saas.menu_roles')}</h3>
          <p className="text-sm font-bold text-content-muted mt-1">{t('saas.console.system.roles_note')}</p>
        </div>
        <Link to="/admin/roles" className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-border px-4 text-sm font-black text-content hover:bg-surface-muted">
          {t('saas.menu_roles')}
        </Link>
      </div>

      {/* The running build, for the platform's owner only: to see that a new version has arrived
          (seen-home-order-login-polish-task.md, phase 4). It left the sign-in page and the shop's settings. */}
      <BuildStamp className="mt-10 text-center" />
    </div>
  );
}
