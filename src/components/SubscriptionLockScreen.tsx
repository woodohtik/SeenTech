import { SHOP_DELETE_WITHIN_DAYS } from '../legal/shopRetention';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localeOf } from '../lib/direction';
import { SUPPORT_EMAIL } from '../constants/support';
import PageSkeleton from './PageSkeleton';
import type { LockFrame } from './billing/LockedOwner';
import { StateActions, StateButton, StatePill, StateText, StateTitle } from './state/StateParts';
import { StateLinkButton } from './state/StateFigures';
import StateScreen from './state/StateScreen';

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
 * shop sees once its trial or subscription has ended: its own shopfront, shut
 * (seen-state-screens-task.md). The owner's panel is the subscription page's
 * own (BillingSettings with `lock`): the price, the one button, the pay page,
 * the receipts and the export. The staff are told to ask the owner. Every
 * locked shop is told until when its data is kept (90 days from the lock),
 * and that it can renew or export before that day.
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
  const [view, setView] = useState<{ scene: 'locked' | 'held'; plain: boolean }>(() => ({ scene: 'locked', plain: /[?&](pay|invoices)=1/.test(window.location.search) }));
  const [peek, setPeek] = useState(false);
  const onView = useCallback((v: typeof view) => { setView(v); if (v.plain) setPeek(false); }, []);
  const lock = useMemo<LockFrame>(() => ({ onView, onPeek: setPeek }), [onView]);
  const frame = { shopName: tenant ? tenant.name ?? '' : undefined, title: tenant?.name || t('subscription.workspace_fallback_name'), account: { email: userEmail, onLogout, logoutLabel: t('common.logout_from_account') }, dir };

  if (isOwner && tenant) {
    return (
      <StateScreen {...frame} scene={view.scene} plain={view.plain} peek={peek} data-subscription={view.plain ? undefined : view.scene === 'held' ? 'review' : 'locked'}>
        <React.Suspense fallback={<PageSkeleton />}><BillingSettings tenantId={tenant.id} lock={lock} /></React.Suspense>
      </StateScreen>
    );
  }
  // Decision 10 (7 December 2026): every locked shop, paid or trial, is told until when its data is kept.
  const purgeAt = tenant?.purge_at ? new Date(tenant.purge_at).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'long' }) : null;
  return (
    <StateScreen {...frame} scene="staff">
      <StatePill tone="bad">{t('billing.card.locked_pill')}</StatePill>
      <StateTitle>{t('subscription.lock_staff_title')}</StateTitle>
      <StateText>{t('subscription.lock_ask_owner')}</StateText>
      {purgeAt && <StateText role="alert">{t('subscription.lock_purge_warning', { date: purgeAt, days: SHOP_DELETE_WITHIN_DAYS })}</StateText>}
      <StateActions>
        <StateButton main onClick={() => window.location.reload()}>{t('common.retry')}</StateButton>
        <StateLinkButton href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('subscription.activation_email_subject'))}`}>{t('subscription.lock_contact_support')}</StateLinkButton>
      </StateActions>
    </StateScreen>
  );
}
