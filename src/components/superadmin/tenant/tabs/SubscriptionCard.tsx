import React from 'react';
import { useTranslation } from 'react-i18next';
import { SubscriptionStateBadge, daysLeftText } from '../../SubscriptionStateBadge';
import { useAdminPlans } from '../../adminData';
import { getPlanName, getSubscriptionInfo } from '../../../../utils/tenantSubscription';
import { localeOf } from '../../../../lib/direction';
import { toTenant, type TenantPageData } from '../tenantPageData';

/** Where the shop's subscription stands: the state, the plan and its dates. */
export default function SubscriptionCard({ page }: { page: TenantPageData }) {
  const { t, i18n } = useTranslation();
  const { data: plans = [] } = useAdminPlans();
  const tn = page.tenant;
  const info = getSubscriptionInfo(plans, toTenant(tn));
  const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'medium' }) : '—');
  const rows: [string, string][] = [
    [t('saas.tenant_page.subscription.plan'), getPlanName(plans, tn.plan_id || '', t('saas.tenants.custom_plan'))],
    [t('saas.tenant_page.subscription.joined'), date(tn.created_at)],
    [info.isTrial ? t('saas.tenant_page.subscription.trial_ends') : t('saas.tenant_page.subscription.ends'),
      date(info.isTrial ? tn.trial_ends_at : tn.subscription_end_date)],
    [t('saas.tenant_page.subscription.left'), daysLeftText(info, t)],
  ];
  return (
    <section className="bg-surface rounded-2xl border border-border p-5" data-subscription-card>
      <h2 className="text-base font-black text-content flex items-center justify-between gap-2">
        {t('saas.tenant_page.subscription.title')}
        <SubscriptionStateBadge info={info} />
      </h2>
      <dl className="mt-3 divide-y divide-border">
        {rows.map(([k, v]) => (
          <div key={k} className="py-2 flex justify-between gap-3 text-sm">
            <dt className="font-bold text-content-muted">{k}</dt>
            <dd className="font-black text-content text-end">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
