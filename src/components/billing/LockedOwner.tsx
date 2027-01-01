import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BUSINESS_INFO } from '../../constants/businessInfo';
import { SUPPORT_EMAIL } from '../../constants/support';
import { useToast } from '../../contexts/ToastContext';
import { ACTIVATION_BUSINESS_DAYS } from '../../legal/refundTerms';
import { SHOP_DELETE_WITHIN_DAYS } from '../../legal/shopRetention';
import { normalizeLang } from '../../lib/direction';
import { cn } from '../../lib/utils';
import type { SubscriptionRequest } from '../../services/subscriptionRequestService';
import { exportTenantData } from '../../services/tenantExportService';
import { planNameText } from '../../utils/planText';
import { openWhatsApp } from '../../utils/whatsapp';
import { PriceDisplay } from '../PriceDisplay';
import { KeepRing, STATE_LINK, StateLinks, StatePrice } from '../state/StateFigures';
import { StateActions, StateButton, StatePill, StateText, StateTitle } from '../state/StateParts';
import { planTermText } from './SubscriptionCommitment';
import type { BillingPlan, BillingTenant } from './subscriptionState';

/** What the locked screen asks of the frame around it (SubscriptionLockScreen). */
export type LockFrame = { onView: (v: { scene: 'locked' | 'held'; plain: boolean }) => void; onPeek: (on: boolean) => void };

/** The same screen before its data is here, or when it could not be read: the lock is known already. */
export function LockedUnread({ failed, onAgain }: { failed: boolean; onAgain: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <StatePill tone="bad">{t('billing.card.locked_pill')}</StatePill>
      <StateTitle>{t('billing.card.locked_title')}</StateTitle>
      {failed
        ? <><StateText role="alert">{t('billing.load_failed')}</StateText><StateActions><StateButton main onClick={onAgain}>{t('billing.load_again')}</StateButton></StateActions></>
        : <div role="status" aria-label={t('billing.loading_text')} className="h-64 rounded-xl bg-surface-muted" />}
    </>
  );
}

/**
 * The owner's words on the locked screen (seen-state-screens-task.md): what happened, the price of the shop's own
 * plan, until when its data is kept, and one button. Everything the subscription page offered is in the links below.
 */
export default function LockedOwner({ tenantId, tenant, plan, online, pending, hasPayments, day, onPay, onPayments, onPeek }: {
  tenantId: string; tenant: BillingTenant;
  /** What the pay page opens on. */
  plan: BillingPlan | undefined;
  /** Whether this shop can pay online now. */
  online: boolean;
  pending: SubscriptionRequest | null; hasPayments: boolean; day: (v: string | Date) => string;
  onPay: () => void; onPayments: () => void; onPeek: (on: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const { error: toastError } = useToast();
  const [exporting, setExporting] = useState(false);
  const lang = normalizeLang(i18n.language);
  const daysLeft = tenant.purge_at ? Math.max(0, Math.ceil((new Date(tenant.purge_at).getTime() - Date.now()) / 86_400_000)) : 0;
  const exportData = async () => {
    setExporting(true);
    try { await exportTenantData(tenantId, tenant.name ?? undefined); } catch (err) { toastError(err); } finally { setExporting(false); }
  };
  const planName = plan ? planNameText(plan.name, t) : '';
  const lift = { onMouseEnter: () => onPeek(true), onFocus: () => onPeek(true), onMouseLeave: () => onPeek(false), onBlur: () => onPeek(false) };

  return (
    <>
      {pending ? <StatePill tone="wait">{t('billing.card.review_pill')}</StatePill> : <StatePill tone="bad">{t('billing.card.locked_pill')}</StatePill>}
      <StateTitle>{pending ? t('billing.card.review_title') : t('billing.card.locked_title')}</StateTitle>
      {pending
        ? <StateText>{t('billing.card.review_sent', { date: day(pending.created_at) })} <PriceDisplay amount={pending.amount} />. {t('billing.card.review_text', { days: ACTIVATION_BUSINESS_DAYS })}</StateText>
        : <StateText>{online ? t('billing.lock.online_text') : t('billing.lock.text')}</StateText>}
      {!pending && plan && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatePrice amount={Number(plan.price)} className="gap-2 font-heading text-[46px]/none font-extrabold text-content" sign="-mt-2 h-9" />
          <StateText>{plan.billing_period === 'month' ? t('billing.history.item', { plan: planName, term: planTermText('month', lang) }) : t('billing.lock.plan_year', { plan: planName })}</StateText>
        </div>
      )}
      {tenant.purge_at && (
        <div className="flex items-center gap-[18px] rounded-xl bg-surface-muted px-[18px] py-3.5">
          <KeepRing days={daysLeft} unit={t('billing.lock.days_unit', { count: daysLeft })} />
          <p className="m-0 text-base leading-[1.55] text-content-muted in-[:lang(ur)]:leading-[1.75]"><strong className="block text-lg/normal font-semibold text-content">{t('billing.lock.keep_title', { date: day(tenant.purge_at) })}</strong>{t('billing.lock.keep_text', { days: SHOP_DELETE_WITHIN_DAYS })}</p>
        </div>
      )}
      {!pending && <StateActions><StateButton main onClick={onPay} {...lift}>{t('billing.card.locked_button')}</StateButton></StateActions>}
      <StateLinks label={t('billing.lock.links')}>
        {/* A transfer is on its way: paying online is there, but it is not what the screen asks for. */}
        {pending && online && <button type="button" className={STATE_LINK} onClick={onPay}>{t('billing.card.review_online')}</button>}
        <button type="button" className={STATE_LINK} disabled={exporting} onClick={() => void exportData()}>{exporting ? t('billing.data.exporting') : t('billing.data.export')}</button>
        <button type="button" className={STATE_LINK} onClick={() => { openWhatsApp({ phone: BUSINESS_INFO.supportPhone, message: '', kind: 'internal' }); }}>{t('subscription.lock_contact_support')}</button>
        {hasPayments && <button type="button" className={STATE_LINK} onClick={onPayments}>{t('billing.history.title')}</button>}
        <a className={STATE_LINK} href={lang === 'ar' ? '/refund' : `/refund?lang=${lang}`} target="_blank" rel="noopener noreferrer">{t('billing.help.refund')}</a>
        <a className={cn(STATE_LINK, 'text-danger')} href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('billing.data.delete_subject'))}&body=${encodeURIComponent(`${tenant.name || ''} (${tenantId})`)}`}>{t('billing.data.request_delete')}</a>
      </StateLinks>
    </>
  );
}
