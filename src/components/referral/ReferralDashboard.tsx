import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import WalletCard from './WalletCard';
import ReferralLinkCard from './ReferralLinkCard';
import { ReferralList, ReferralSummary, WithdrawalList } from './ReferralLists';
import WithdrawModal from './WithdrawModal';
import ReferralDashboardSkeleton from './ReferralDashboardSkeleton';
import type { DashboardReferral, DashboardSettings, DashboardWallet, DashboardWithdrawal } from './types';

/**
 * The referral page, one for a shop and a partner (seen-referral-program-fix-unify-task.md,
 * phase 3): the wallet, the link, the summary, then the referrals and the
 * withdrawals. Shows only; the containers (Referral.tsx, PartnerReferrals.tsx)
 * read the data and pass it in, the partner adding its own top bar.
 * One width for both; its own loading shape (not the app's).
 */
export interface ReferralDashboardProps {
  title: string;
  description: string;
  /** Above the title: the partner portal's bar. */
  topBar?: React.ReactNode;
  loading: boolean;
  settings: DashboardSettings;
  wallet: DashboardWallet;
  link: string;
  referrals: readonly DashboardReferral[];
  withdrawals: readonly DashboardWithdrawal[];
  onRequestWithdrawal: (amount: number, iban: string, beneficiary: string) => Promise<void>;
}

export { ReferralDashboardSkeleton };

export default function ReferralDashboard(props: ReferralDashboardProps) {
  const { t } = useTranslation();
  const { settings, wallet } = props;
  const [withdrawing, setWithdrawing] = useState(false);

  return (
    <div className="@container mx-auto w-full max-w-[960px] space-y-4">
      {props.topBar}
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-extrabold text-content @min-[640px]:text-3xl">{props.title}</h1>
        <p className="text-base text-content-muted">{props.description}</p>
      </header>
      {props.loading ? <ReferralDashboardSkeleton /> : (
        <>
          {!settings.enabled && (
            <p role="status" className="rounded-2xl border border-warning/30 bg-[var(--seen-warning-bg)] p-4 text-sm font-bold text-warning">
              {t('referral_dashboard.program_disabled_notice')}
            </p>
          )}
          <WalletCard wallet={wallet} minWithdrawal={settings.minWithdrawal} referralCount={props.referrals.length} onWithdraw={() => setWithdrawing(true)} />
          <div className="grid grid-cols-1 gap-4 @min-[720px]:grid-cols-[1.2fr_1fr]">
            <ReferralLinkCard link={props.link} reward={settings.rewardPerReferral} enabled={settings.enabled && !!props.link} />
            <ReferralSummary referrals={props.referrals} />
          </div>
          <ReferralList referrals={props.referrals} />
          <WithdrawalList withdrawals={props.withdrawals} />
        </>
      )}
      {withdrawing && (
        <WithdrawModal isOpen balance={wallet.balance} minWithdrawal={settings.minWithdrawal} onClose={() => setWithdrawing(false)}
          onSubmit={async (amount, iban, name) => { await props.onRequestWithdrawal(amount, iban, name); setWithdrawing(false); }} />
      )}
    </div>
  );
}
