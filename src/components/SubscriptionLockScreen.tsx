import { SHOP_DELETE_WITHIN_DAYS } from '../legal/shopRetention';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { LogOut } from 'lucide-react';
import { localeOf } from '../lib/direction';
import { SUPPORT_EMAIL } from '../constants/support';
import PageSkeleton from './PageSkeleton';
import { StatusPill } from './billing/StatusPill';

const BillingSettings = React.lazy(() => import('./BillingSettings'));

type LockedTenant = {
  id: string;
  name?: string | null;
  owner_uid?: string | null;
  is_trial?: boolean | null;
  purge_at?: string | null;
};

/**
 * seen-readiness-fixes-task.md P5 (PLATFORM-02, PLATFORM-03): the screen a
 * shop sees once its trial or subscription has ended. The owner gets the
 * subscription page itself (seen-subscription-page-redesign-task.md): the
 * locked card with its one button, the pay page, the receipts and the export.
 * The staff are told to ask the owner. Every locked shop is told until when
 * its data is kept (90 days from the lock), and that it can renew or export
 * before that day.
 */
export default function SubscriptionLockScreen({
  tenant, userId, userEmail, dir, onLogout,
}: {
  tenant: LockedTenant | null;
  userId: string;
  userEmail?: string | null;
  dir: 'rtl' | 'ltr';
  onLogout: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isOwner = !!tenant?.id && !!tenant.owner_uid && tenant.owner_uid === userId;
  // Decision 10 (7 December 2026): every locked shop, paid or trial, is told until when its data is kept.
  const purgeAt = tenant?.purge_at ? new Date(tenant.purge_at).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'long' }) : null;

  return (
    <div className="min-h-screen bg-surface-muted px-4 py-6 sm:px-6 sm:py-10" dir={dir}>
      <div className="mx-auto flex max-w-[1040px] flex-col gap-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="m-0 text-lg font-semibold text-content">{tenant?.name || t('subscription.workspace_fallback_name')}</p>
            {userEmail && <p className="m-0 text-base text-content-muted [overflow-wrap:anywhere]"><bdi dir="ltr">{userEmail}</bdi></p>}
          </div>
          <button type="button" onClick={onLogout} className="inline-flex min-h-12 cursor-pointer items-center gap-2 text-lg font-semibold text-brand hover:underline">
            <LogOut size={20} aria-hidden="true" />
            {t('common.logout_from_account')}
          </button>
        </header>

        {isOwner && tenant ? (
          <React.Suspense fallback={<PageSkeleton />}>
            <BillingSettings tenantId={tenant.id} />
          </React.Suspense>
        ) : (
          <section aria-labelledby="lock-title" className="flex flex-col items-start gap-4 rounded-xl border border-border bg-surface p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="lock-title" className="m-0 text-2xl font-extrabold text-content">{t('subscription.lock_staff_title')}</h2>
              <StatusPill tone="bad">{t('billing.card.locked_pill')}</StatusPill>
            </div>
            <p className="m-0 text-lg text-content">{t('subscription.lock_ask_owner')}</p>
            {purgeAt && <p role="alert" className="m-0 text-lg text-content-muted">{t('subscription.lock_purge_warning', { date: purgeAt, days: SHOP_DELETE_WITHIN_DAYS })}</p>}
            <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('subscription.activation_email_subject'))}`} className="inline-flex min-h-12 items-center text-lg font-semibold text-brand hover:underline">
              {t('subscription.lock_contact_support')}
            </a>
          </section>
        )}
      </div>
    </div>
  );
}
