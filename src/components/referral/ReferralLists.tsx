import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../ui/Card';
import { CurrencySymbol } from '../CurrencySymbol';
import { referralStatus, summarizeReferrals, type ReferralState } from './referralDashboardModel';
import type { DashboardReferral, DashboardWithdrawal } from './types';

/** The summary, the referrals and the withdrawals -- status colours from tokens.css only. */
const CHIP = 'inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-bold';
const STATE_CHIP: Record<ReferralState, string> = {
  credited: 'bg-[var(--seen-success-bg)] text-success',
  pending: 'bg-[var(--seen-warning-bg)] text-warning',
  expired: 'bg-surface-muted text-content-muted',
  rejected: 'bg-[var(--seen-danger-bg)] text-danger',
};
const WITHDRAWAL_CHIP: Record<string, string> = {
  paid: 'bg-[var(--seen-success-bg)] text-success',
  rejected: 'bg-[var(--seen-danger-bg)] text-danger',
  pending: 'bg-[var(--seen-warning-bg)] text-warning',
};
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB');

export function ReferralSummary({ referrals }: { referrals: readonly DashboardReferral[] }) {
  const { t } = useTranslation();
  const { subscribed, waiting } = summarizeReferrals(referrals);
  return (
    <Card className="p-5 @min-[640px]:p-6">
      <h2 className="mb-3 text-base font-bold text-content">{t('referral_dashboard.summary_title')}</h2>
      <dl className="grid grid-cols-2 divide-x divide-border rtl:divide-x-reverse">
        <div className="pe-4">
          <dd className="font-heading text-3xl font-extrabold text-success tabular-nums">{subscribed}</dd>
          <dt className="text-sm font-medium text-content-muted">{t('referral_dashboard.subscribed')}</dt>
        </div>
        <div className="ps-4">
          <dd className="font-heading text-3xl font-extrabold text-warning tabular-nums">{waiting}</dd>
          <dt className="text-sm font-medium text-content-muted">{t('referral_dashboard.waiting')}</dt>
        </div>
      </dl>
    </Card>
  );
}

export function ReferralList({ referrals }: { referrals: readonly DashboardReferral[] }) {
  const { t } = useTranslation();
  return (
    <Card className="p-5 @min-[640px]:p-6">
      <h2 className="mb-2 text-base font-bold text-content">{t('referral_dashboard.your_referrals', { n: referrals.length })}</h2>
      {referrals.length === 0 ? (
        <p className="py-4 text-center text-sm text-content-muted">{t('referral_dashboard.no_referrals')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {referrals.map((r) => {
            const state = referralStatus(r);
            return (
              <li key={r.id} data-referral={state} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <span className={`${CHIP} ${STATE_CHIP[state]}`}>
                  {state === 'credited'
                    ? <>+<bdi dir="ltr" className="tabular-nums">{money(r.reward_amount)}</bdi><CurrencySymbol className="h-[0.9em] w-auto" /></>
                    : t(`referral_dashboard.status.${state}`)}
                </span>
                <span className="min-w-0 flex-1 truncate text-base font-semibold text-content">{r.shopName || t('referral_dashboard.unnamed_shop')}</span>
                <span className="text-sm text-content-muted">{t(`referral_dashboard.status.${state}_text`)}</span>
                <bdi dir="ltr" className="text-sm text-content-muted tabular-nums">{day(r.created_at)}</bdi>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function WithdrawalList({ withdrawals }: { withdrawals: readonly DashboardWithdrawal[] }) {
  const { t } = useTranslation();
  if (!withdrawals.length) return null;
  return (
    <Card className="p-5 @min-[640px]:p-6">
      <h2 className="mb-2 text-base font-bold text-content">{t('referral_dashboard.withdrawals_title')}</h2>
      <ul className="divide-y divide-border">
        {withdrawals.map((w) => {
          // An old «approved» is still under way: shown as under review.
          const status = w.status === 'paid' || w.status === 'rejected' ? w.status : 'pending';
          return (
            <li key={w.id} className="flex items-center gap-3 py-3">
              <span className={`${CHIP} ${WITHDRAWAL_CHIP[status]}`}>{t(`referral_dashboard.withdrawal.${status}`)}</span>
              <bdi dir="ltr" className="text-sm text-content-muted tabular-nums">{day(w.requested_at)}</bdi>
              <span className="ms-auto inline-flex items-center gap-1 text-base font-semibold text-content">
                <bdi dir="ltr" className="tabular-nums">{money(w.amount)}</bdi><CurrencySymbol className="h-[0.9em] w-auto" />
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
