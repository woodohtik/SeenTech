/**
 * PartnerReferrals — the referral partner's page (/partner/referrals), an
 * account apart from any shop. It finds the partner, reads the data and
 * hands it to the shared ReferralDashboard -- the same page a shop sees
 * (seen-referral-program-fix-unify-task.md, phase 3) -- with the portal's
 * own bar (its name and sign out) on top.
 * التوصيل: <Route path="/partner/referrals" element={<PartnerReferrals />} /> (App.tsx)
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Handshake, LogOut } from 'lucide-react';
import {
  ensurePartnerReferralCode, partnerReferralLink, getPartnerWallet, listPartnerReferrals, listMyPartnerWithdrawals,
  listPartnerReferralShopNames, requestPartnerWithdrawal, getPartnerReferralProgramSettings,
  MIN_PARTNER_WITHDRAWAL, REWARD_PER_PARTNER_REFERRAL,
} from '../../services/partnerReferralService';
import { supabase } from '../../lib/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useDirection } from '../../lib/direction';
import { useToast } from '../../contexts/ToastContext';
import { Button } from '../ui/Button';
import ReferralDashboard from '../referral/ReferralDashboard';
import type { DashboardReferral, DashboardSettings, DashboardWallet, DashboardWithdrawal } from '../referral/types';

// Right after signing up, the partner's row may not be visible yet on the
// pooled connection (as AuthContext.tsx notes for a new shop): a few tries
// with a growing pause rather than failing on the first.
async function withRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < tries; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 400 * attempt));
    try { return await fn(); } catch (e) { last = e; }
  }
  throw last;
}

export default function PartnerReferrals() {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { handleError } = useToast();
  const { session, logout } = useAuth();
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [link, setLink] = useState('');
  const [wallet, setWallet] = useState<DashboardWallet>({ balance: 0, total_earned: 0 });
  const [referrals, setReferrals] = useState<DashboardReferral[]>([]);
  const [withdrawals, setWithdrawals] = useState<DashboardWithdrawal[]>([]);
  const [settings, setSettings] = useState<DashboardSettings>({ enabled: true, rewardPerReferral: REWARD_PER_PARTNER_REFERRAL, minWithdrawal: MIN_PARTNER_WITHDRAWAL });

  const load = useCallback(async (pid: string) => {
    setLoading(true);
    try {
      const code = await withRetry(() => ensurePartnerReferralCode(pid));
      setLink(partnerReferralLink(code));
      const [w, refs, wd, s, names] = await Promise.all([
        getPartnerWallet(pid), listPartnerReferrals(pid), listMyPartnerWithdrawals(pid), getPartnerReferralProgramSettings(), listPartnerReferralShopNames(),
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
  }, [handleError, t]);

  const uid = session?.user?.id;
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    (async () => {
      let found: { id: string } | null = null;
      for (let attempt = 0; attempt < 4 && !found; attempt++) {
        if (attempt > 0) await new Promise((r) => setTimeout(r, 400 * attempt));
        const { data } = await supabase.from('referral_partners').select('id').eq('uid', uid).maybeSingle();
        found = data ?? null;
      }
      if (cancelled) return;
      if (found?.id) { setPartnerId(found.id); void load(found.id); } else setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [uid, load]);

  const topBar = (
    <div className="flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-2 text-base font-bold text-content">
        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-surface text-brand"><Handshake size={18} aria-hidden="true" /></span>
        {t('partner_referral.portal')}
      </span>
      <Button type="button" variant="secondary" onClick={() => logout()} className="h-11">
        <LogOut size={18} aria-hidden="true" />{t('partner_referral.logout')}
      </Button>
    </div>
  );

  return (
    <div dir={dir} className="min-h-screen bg-surface-muted px-4 py-6">
      <ReferralDashboard
        topBar={topBar}
        title={t('partner_referral.title')}
        description={t('partner_referral.subtitle', { reward: settings.rewardPerReferral })}
        loading={loading}
        settings={settings}
        wallet={wallet}
        link={link}
        referrals={referrals}
        withdrawals={withdrawals}
        onRequestWithdrawal={async (amount, iban, name) => {
          if (!partnerId) return;
          await requestPartnerWithdrawal(partnerId, amount, iban, name);
          await load(partnerId);
        }}
      />
    </div>
  );
}
