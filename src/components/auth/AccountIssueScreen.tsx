import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, LogOut, RefreshCw } from 'lucide-react';
import { useDirection } from '../../lib/direction';

// Moved from App.tsx unchanged (seen-legacy-account-relink-task.md, phase 3), with two variants
// added: an old platform admin, and a shop whose setup is done but which was not found.
export type AccountIssueVariant = 'no_profile' | 'not_approved' | 'error' | 'legacy_admin' | 'setup_done_no_shop';

/** Which screen: a failed check first, then what AuthContext found (accountIssue), then no profile. */
export function accountIssueVariant({ resolveError, hasNoProfile, accountIssue }: {
  resolveError: string | null;
  hasNoProfile: boolean;
  accountIssue?: 'legacy_admin' | 'setup_done_no_shop' | null;
}): AccountIssueVariant {
  if (resolveError) return 'error';
  if (accountIssue) return accountIssue;
  return hasNoProfile ? 'no_profile' : 'not_approved';
}

/**
 * Every "authenticated but can't route you anywhere" case used to funnel
 * into a silent sign-out (StaleAccountRedirect, now removed): the user saw
 * a spinner, then landed back on /login with zero explanation. That made a
 * transient network blip indistinguishable from "your account is broken"
 * and a broken registration indistinguishable from "login doesn't work".
 * This always shows *something* concrete instead, with a retry path that
 * costs nothing when the cause was transient.
 */
export default function AccountIssueScreen({ variant, email, detail, onRetry, onLogout }: {
  variant: AccountIssueVariant;
  email: string | null | undefined;
  detail?: string | null;
  onRetry: () => void;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const { dir, isRtl } = useDirection();
  const copy = {
    no_profile: { title: t('login.incomplete_account_title'), desc: t('login.incomplete_account_desc') },
    not_approved: { title: t('login.account_not_approved_title'), desc: t('login.account_not_approved_desc') },
    error: { title: t('login.account_check_failed_title'), desc: t('login.account_check_failed_desc') },
    legacy_admin: { title: t('login.legacy_admin_title'), desc: t('login.legacy_admin_desc') },
    setup_done_no_shop: { title: t('login.setup_done_no_shop_title'), desc: t('login.setup_done_no_shop_desc') },
  }[variant];
  return (
    <div className={`min-h-screen flex items-center justify-center bg-surface-muted ${isRtl ? 'text-right' : 'text-left'} p-6 font-sans`} dir={dir}>
      <div
        className="seen-enter-zoom max-w-md w-full bg-surface rounded-3xl shadow-2xl p-10 border border-warning/20 text-center relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 w-32 h-32 bg-warning/10 rounded-full blur-3xl opacity-50 -mr-16 -mt-16" />
        <div className="w-20 h-20 bg-[var(--seen-warning-bg)] text-warning rounded-3xl flex items-center justify-center mx-auto mb-6 border border-warning/20">
          <AlertCircle size={40} />
        </div>
        <h2 className="text-2xl font-black text-content mb-3">{copy.title}</h2>
        <p className="text-content-muted font-medium leading-relaxed mb-2 px-2 text-sm">
          {copy.desc}
        </p>
        {email && <p className="text-content-muted font-mono text-sm mt-2">{email}</p>}
        {detail && <p className="text-content-muted font-mono text-sm mt-1 break-all" dir="ltr">{detail}</p>}
        <div className="space-y-3 mt-8">
          <button
            onClick={onRetry}
            className="w-full bg-brand hover:bg-brand/90 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-brand/10 flex items-center justify-center gap-2"
          >
            <RefreshCw size={18} />
            {t('common.retry')}
          </button>
          <button
            onClick={onLogout}
            className="w-full bg-surface-muted hover:bg-border text-content py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
          >
            <LogOut size={18} />
            {t('common.logout_from_account')}
          </button>
        </div>
      </div>
    </div>
  );
}
