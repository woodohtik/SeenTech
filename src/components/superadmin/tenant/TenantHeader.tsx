import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, CalendarPlus, CheckCircle, Headphones, MapPin, Clock, Hash } from 'lucide-react';
import { Icon } from '../../ui/Icon';
import { SubscriptionStateBadge } from '../SubscriptionStateBadge';
import ActivatePlanModal from '../ActivatePlanModal';
import ExtendTrialModal from '../ExtendTrialModal';
import { useAdminPlans, useRefreshAdminData } from '../adminData';
import { getPlanName, getSubscriptionInfo } from '../../../utils/tenantSubscription';
import { localeOf } from '../../../lib/direction';
import { platformCan, whyNotKey } from '../../../shared/platformPermissions';
import GuardedButton from './GuardedButton';
import SetupStateBadge from './SetupStateBadge';
import { toTenant, type TenantPageData } from './tenantPageData';
import type { useTenantActions } from './useTenantActions';

export interface TenantHeaderProps {
  page: TenantPageData;
  actions: ReturnType<typeof useTenantActions>;
  verticalName: (key?: string | null) => string;
  refresh: () => void;
}

/** The shop's header, fixed above the tabs: who it is, where its subscription stands, and its actions. */
export default function TenantHeader({ page, actions, verticalName, refresh }: TenantHeaderProps) {
  const { t, i18n } = useTranslation();
  const { data: plans = [] } = useAdminPlans();
  const refreshAdmin = useRefreshAdminData();
  const [modal, setModal] = useState<'activate' | 'extend' | null>(null);
  const tn = page.tenant;
  const tenant = toTenant(tn);
  const info = getSubscriptionInfo(plans, tenant);
  const role = page.role;
  const why = (cap: Parameters<typeof whyNotKey>[0]) => t(whyNotKey(cap));
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' }) : t('saas.tenant_page.never'));
  const done = () => {
    setModal(null);
    refresh();
    void refreshAdmin();
  };

  return (
    <header className="bg-surface rounded-2xl border border-border p-5 space-y-4" data-tenant-header>
      <div className="flex items-start gap-4">
        <div className="size-14 shrink-0 rounded-2xl bg-brand/10 text-brand flex items-center justify-center overflow-hidden text-2xl font-black">
          {tn.logo_url ? <img src={tn.logo_url} alt="" className="size-full object-cover" /> : tn.name.trim().charAt(0)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-black text-content break-words">{tn.name}</h2>
            <SubscriptionStateBadge info={info} />
            <SetupStateBadge tenantId={tn.id} />
            {tn.is_test && <span className="text-sm font-black px-2 py-0.5 rounded-full bg-surface-muted text-content-muted border border-border">{t('saas.tenant_page.test_shop')}</span>}
          </div>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold text-content-muted">
            <li className="flex items-center gap-1"><Icon name="file-invoice" size={14} />{getPlanName(plans, tn.plan_id || '', t('saas.tenants.custom_plan'))}</li>
            <li>{verticalName(tn.vertical)}</li>
            {tn.customer_id && <li className="flex items-center gap-1"><Hash size={14} aria-hidden /><span dir="ltr">{tn.customer_id}</span></li>}
            {tn.city && <li className="flex items-center gap-1"><MapPin size={14} aria-hidden />{tn.city}</li>}
            <li className="flex items-center gap-1"><Clock size={14} aria-hidden />{t('saas.tenant_page.last_activity')}: {date(page.last_activity_at)}</li>
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label={t('saas.tenant_page.actions.label')}>
        <GuardedButton allowed={platformCan(role, 'support_login')} reason={why('support_login')} onClick={actions.askShop} busy={actions.busy === 'support'} icon={<Headphones size={16} aria-hidden />} tone="primary">
          {t('saas.tenant_page.actions.support_login')}
        </GuardedButton>
        <GuardedButton allowed={platformCan(role, 'billing')} reason={why('billing')} onClick={() => setModal('activate')} icon={<Icon name="file-invoice" size={16} />}>
          {t('saas.tenant_page.actions.activate_plan')}
        </GuardedButton>
        <GuardedButton allowed={platformCan(role, 'billing')} reason={why('billing')} onClick={() => setModal('extend')} icon={<CalendarPlus size={16} aria-hidden />}>
          {t('saas.tenant_page.actions.extend_trial')}
        </GuardedButton>
        <GuardedButton allowed={platformCan(role, 'disable')} reason={why('disable')} onClick={actions.toggleStatus} busy={actions.busy === 'status'}
          icon={actions.isActive ? <Ban size={16} aria-hidden /> : <CheckCircle size={16} aria-hidden />} tone={actions.isActive ? 'danger' : 'default'}>
          {actions.isActive ? t('saas.tenant_page.actions.disable') : t('saas.tenant_page.actions.enable')}
        </GuardedButton>
      </div>

      {modal === 'activate' && (
        <ActivatePlanModal isOpen tenant={{ id: tn.id, name: tn.name, planId: tn.plan_id }} plans={plans} onClose={() => setModal(null)} onDone={done} />
      )}
      {modal === 'extend' && <ExtendTrialModal isOpen tenant={{ id: tn.id, name: tn.name }} onClose={() => setModal(null)} onDone={done} />}
    </header>
  );
}
