import React from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { localeOf } from '../../lib/direction';
import type { SubscriptionInfo, SubscriptionState } from '../../utils/tenantSubscription';

/**
 * The shop's real subscription state, in one badge
 * (seen-superadmin-audit-2026-12-10-task.md, phase 2 item 1):
 * «تجربة (باقي X)», «تجربة منتهية، مقفل», «مدفوع (حتى تاريخ)», «مدفوع منتهي», «معطّل».
 */
const TONE: Record<SubscriptionState, string> = {
  trial: 'bg-info/10 text-info border-info/20',
  trial_ended: 'bg-[var(--seen-danger-bg)] text-danger border-danger/20',
  paid: 'bg-[var(--seen-success-bg)] text-success border-success/20',
  paid_ended: 'bg-[var(--seen-warning-bg)] text-warning border-warning/20',
  disabled: 'bg-surface-muted text-content-muted border-border',
};

export function subscriptionStateText(info: SubscriptionInfo, t: TFunction, lang: string): string {
  switch (info.state) {
    case 'trial':
      return t('saas.console.state.trial', { count: Math.max(0, info.daysLeft ?? 0) });
    case 'trial_ended':
      return t('saas.console.state.trial_ended');
    case 'paid':
      return info.expiryDate
        ? t('saas.console.state.paid_until', { date: info.expiryDate.toLocaleDateString(localeOf(lang)) })
        : t('saas.console.state.paid');
    case 'paid_ended':
      return t('saas.console.state.paid_ended');
    default:
      return t('saas.console.state.disabled');
  }
}

/** «باقي X يوم» or «انتهت قبل X يوم»: the days, either side of the end. */
export function daysLeftText(info: SubscriptionInfo, t: TFunction): string {
  if (info.daysLeft === null) return t('saas.console.days.no_end');
  if (info.daysLeft < 0) return t('saas.console.days.ended_ago', { count: -info.daysLeft });
  return t('saas.console.days.left', { count: info.daysLeft });
}

export function SubscriptionStateBadge({ info, className }: { info: SubscriptionInfo; className?: string }) {
  const { t, i18n } = useTranslation();
  return (
    <span
      data-subscription-state={info.state}
      className={cn('inline-flex items-center px-3 py-1 rounded-full text-sm font-black border whitespace-nowrap', TONE[info.state], className)}
    >
      {subscriptionStateText(info, t, i18n.language)}
    </span>
  );
}

/** A small flag beside a shop's name: «تجربة داخلية», «محتمل مكرر», «باقة مدفوعة بدون دفعة». */
export function ShopFlag({ tone, children }: { tone: 'muted' | 'warning' | 'danger'; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-full text-sm font-black border whitespace-nowrap',
        tone === 'muted' && 'bg-surface-muted text-content-muted border-border',
        tone === 'warning' && 'bg-[var(--seen-warning-bg)] text-warning border-warning/20',
        tone === 'danger' && 'bg-[var(--seen-danger-bg)] text-danger border-danger/20',
      )}
    >
      {children}
    </span>
  );
}
