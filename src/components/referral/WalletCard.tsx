import React from 'react';
import { useTranslation } from 'react-i18next';
import { CurrencySymbol } from '../CurrencySymbol';
import { Button } from '../ui/Button';
import { canWithdraw, withdrawProgress } from './referralDashboardModel';
import type { DashboardWallet } from './types';

const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** The wallet: the balance, how far it is from the minimum, and the transfer request. Ink ground (tokens.css). */
export default function WalletCard({ wallet, minWithdrawal, referralCount, onWithdraw }: {
  wallet: DashboardWallet;
  minWithdrawal: number;
  referralCount: number;
  onWithdraw: () => void;
}) {
  const { t } = useTranslation();
  const ready = canWithdraw(wallet.balance, minWithdrawal);
  return (
    <section aria-labelledby="referral-wallet-title" className="rounded-2xl bg-[var(--seen-ink-900)] p-5 text-white @min-[640px]:p-6">
      <h2 id="referral-wallet-title" className="text-base font-bold text-white/80">{t('referral_dashboard.wallet_balance')}</h2>
      <p className="mt-2 flex items-baseline gap-2 font-heading text-5xl font-extrabold leading-none">
        <bdi dir="ltr" className="tabular-nums">{money(wallet.balance)}</bdi>
        <CurrencySymbol className="h-[0.5em] w-auto text-white/70" />
      </p>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={withdrawProgress(wallet.balance, minWithdrawal)} aria-label={t('referral_dashboard.wallet_balance')}>
        <div className="h-full rounded-full bg-white" style={{ width: `${withdrawProgress(wallet.balance, minWithdrawal)}%` }} />
      </div>
      <p className="mt-2 text-sm text-white/80">
        {ready
          ? t('referral_dashboard.ready_to_withdraw')
          : t('referral_dashboard.remaining_to_withdraw', { amount: money(minWithdrawal - wallet.balance) })}
      </p>
      <div className="mt-5 flex flex-col gap-3 border-t border-white/15 pt-4 @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:justify-between">
        <p className="text-sm text-white/80">{t('referral_dashboard.total_earned', { amount: money(wallet.total_earned), refs: referralCount })}</p>
        <Button type="button" disabled={!ready} onClick={onWithdraw} className="h-12 w-full @min-[640px]:w-auto">
          {t('referral_dashboard.request_transfer')}
        </Button>
      </div>
    </section>
  );
}
