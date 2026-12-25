import React from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { readTenantRow } from '../../../lib/tenantRow';
import { useShowcaseShop } from '../../../lib/showcaseShop';
import { SUPPORT_EMAIL } from '../../../constants/support';

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * The days left on the trial or the subscription, as the owner's page
 * counted them (moved from DashboardOwner.tsx): the end date when there is
 * one, else 14 days (trial) or a year from the shop's start.
 */
export function subscriptionDaysLeft(row: { plan_id?: string | null; subscription_end_date?: string | null; trial_ends_at?: string | null; created_at?: string | null }, now: Date = new Date()) {
  const plan = row.plan_id;
  const isTrial = plan === 'free' || !!plan?.includes('trial') || !plan;
  let days: number | null = null;
  const end = row.subscription_end_date || row.trial_ends_at;
  if (end) days = Math.max(0, Math.ceil((new Date(end).getTime() - now.getTime()) / DAY_MS));
  else if (row.created_at) days = Math.max(0, (isTrial ? 14 : 365) - Math.floor((now.getTime() - new Date(row.created_at).getTime()) / DAY_MS));
  return { isTrial, days };
}

/**
 * The owner's notice when the trial or subscription ends in under 3 days
 * (seen-role-readings-gaps-task.md, phase 1: moved as it was). Not the
 * admin's -- their page has no subscription or billing (Q1).
 */
export function SubscriptionNotice({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const tenant = useQuery({ queryKey: ['home_tenant_row', tenantId], enabled: !!tenantId, staleTime: 5 * 60_000, queryFn: async () => (await readTenantRow(tenantId)).data });
  const showcase = useShowcaseShop(); // «محل عرض» (seen-showcase-shop-task.md): no days left
  if (!tenant.data || showcase) return null;
  const { isTrial, days } = subscriptionDaysLeft(tenant.data as any);
  if (days === null || days >= 3) return null;
  return (
    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} data-testid="home-subscription-notice"
      className="bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/20 rounded-2xl p-6 main-900:p-8 flex flex-col main-720:flex-row items-center justify-between gap-6">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center shrink-0 animate-pulse"><AlertTriangle size={24} /></div>
        <div>
          <h3 className="text-base main-640:text-lg font-black text-amber-950 dark:text-amber-200">
            {isTrial ? t('subscription.trial_ending_soon') : t('subscription.subscription_expiring_soon')}
          </h3>
          <p className="text-sm font-medium text-amber-700/85 dark:text-amber-400/85 mt-1 leading-relaxed">
            {days === 0
              ? (isTrial ? t('subscription.trial_ended_today') : t('subscription.subscription_ended_today'))
              : (isTrial ? t('subscription.trial_days_remaining', { count: days }) : t('subscription.subscription_days_remaining', { count: days }))}
          </p>
        </div>
      </div>
      <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('subscription.activation_email_subject'))}`}
        className="w-full main-720:w-auto min-h-11 bg-amber-600 hover:bg-amber-700 text-white px-6 py-3.5 rounded-2xl font-bold text-sm shadow-lg shadow-amber-900/10 transition-all shrink-0 flex items-center justify-center gap-2 border border-amber-700/20">
        <ExternalLink size={15} />
        {t('subscription.contact_support_activate')}
      </a>
    </motion.div>
  );
}
