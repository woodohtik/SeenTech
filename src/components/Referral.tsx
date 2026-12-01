/**
 * Referral — the shop's referral page, inside the app (/referral).
 * It reads the data and hands it to the shared ReferralDashboard, the same
 * page a partner sees (seen-referral-program-fix-unify-task.md, phase 3).
 * التوصيل: <Route path="/referral" element={<Referral tenantId={effectiveTenantId} />} />
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ensureReferralCode, referralLink, getWallet, listReferrals, listMyWithdrawals, listReferralShopNames,
  requestWithdrawal, getReferralProgramSettings, MIN_WITHDRAWAL, REWARD_PER_REFERRAL,
} from '../services/referralService';
import { useToast } from '../contexts/ToastContext';
import ReferralDashboard from './referral/ReferralDashboard';
import type { DashboardReferral, DashboardSettings, DashboardWallet, DashboardWithdrawal } from './referral/types';

export default function Referral({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { handleError } = useToast();
  const [loading, setLoading] = useState(true);
  const [link, setLink] = useState('');
  const [wallet, setWallet] = useState<DashboardWallet>({ balance: 0, total_earned: 0 });
  const [referrals, setReferrals] = useState<DashboardReferral[]>([]);
  const [withdrawals, setWithdrawals] = useState<DashboardWithdrawal[]>([]);
  const [settings, setSettings] = useState<DashboardSettings>({ enabled: true, rewardPerReferral: REWARD_PER_REFERRAL, minWithdrawal: MIN_WITHDRAWAL });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const code = await ensureReferralCode(tenantId);
      setLink(referralLink(code));
      const [w, refs, wd, s, names] = await Promise.all([
        getWallet(tenantId), listReferrals(tenantId), listMyWithdrawals(tenantId), getReferralProgramSettings(), listReferralShopNames(),
      ]);
      setWallet(w);
      setReferrals(refs.map((r) => ({ ...r, qualified_until: r.qualified_until ?? null, shopName: names[r.referred_tenant_id] ?? null })));
      setWithdrawals(wd);
      setSettings(s);
    } catch (e) {
      handleError(e, t('referral_dashboard.load_failed'));
    } finally {
      setLoading(false);
    }
  }, [tenantId, handleError, t]);

  useEffect(() => { if (tenantId) void load(); }, [tenantId, load]);

  return (
    <div className="p-4 main-640:p-6">
      <ReferralDashboard
        title={t('referral.title')}
        description={t('referral.subtitle', { reward: settings.rewardPerReferral })}
        loading={loading}
        settings={settings}
        wallet={wallet}
        link={link}
        referrals={referrals}
        withdrawals={withdrawals}
        onRequestWithdrawal={async (amount, iban, name) => { await requestWithdrawal(tenantId, amount, iban, name); await load(); }}
      />
    </div>
  );
}
