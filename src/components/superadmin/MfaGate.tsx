import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import { Modal } from '../ui/Modal';
import TwoFactorSetup from '../TwoFactorSetup';
import { localeOf } from '../../lib/direction';
import { MfaBackButton } from './MfaBackButton';

/**
 * Two-step verification for the platform's accounts
 * (seen-superadmin-audit-2026-12-10-task.md, phase 2 item 9): a red banner on
 * an account without it, and from saas_settings.mfa_required_from the platform
 * pages give way to the setup alone (SaaSLayout, mfaGateState).
 */
export function MfaBanner({ requiredFrom }: { requiredFrom: Date | null }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const date = requiredFrom?.toLocaleDateString(localeOf(i18n.language), { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <>
      <div role="alert" data-mfa-banner="" className="shrink-0 bg-danger text-white px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
        <span className="flex items-center gap-2 min-w-0">
          <ShieldAlert size={18} className="shrink-0" aria-hidden="true" />
          {date ? t('saas.console.layout.mfa_banner', { date }) : t('saas.console.layout.mfa_banner_plain')}
        </span>
        <button type="button" onClick={() => setOpen(true)} className="min-h-9 rounded-lg bg-white/15 px-3 font-black hover:bg-white/25">
          {t('saas.console.layout.mfa_banner_action')}
        </button>
      </div>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={t('saas.console.layout.mfa_banner_action')} maxWidth="lg">
        <TwoFactorSetup />
      </Modal>
    </>
  );
}

export function MfaRequired() {
  const { t } = useTranslation();
  return (
    <div className="relative min-h-screen bg-surface-muted flex items-center justify-center p-4 pt-20" data-mfa-required="">
      {/* The page had no way out: «رجوع» to the sign-in page (seen-admin-mfa-back-task.md). */}
      <MfaBackButton />
      <div className="w-full max-w-xl space-y-4">
        <div className="bg-surface rounded-2xl border border-border p-6">
          <h1 className="text-2xl font-black text-content flex items-center gap-2">
            <ShieldAlert className="text-danger" size={26} aria-hidden="true" />
            {t('saas.console.layout.mfa_required_title')}
          </h1>
          <p className="text-content-muted font-bold mt-2">{t('saas.console.layout.mfa_required_note')}</p>
        </div>
        <TwoFactorSetup />
        <button type="button" onClick={() => window.location.reload()} className="w-full min-h-11 rounded-xl border-2 border-border bg-surface font-black text-content hover:bg-surface-muted">
          {t('saas.console.layout.reload')}
        </button>
      </div>
    </div>
  );
}
