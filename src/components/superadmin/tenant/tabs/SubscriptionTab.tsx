import React from 'react';
import { useTranslation } from 'react-i18next';
import { PriceDisplay } from '../../../PriceDisplay';
import { localeOf } from '../../../../lib/direction';
import { useTenantSection, type TenantPageData } from '../tenantPageData';
import SubscriptionCard from './SubscriptionCard';
import { SectionState } from './SectionState';
import { MoyasarMode, OnlinePaymentsList, RenewalLinkButton } from '../../OnlinePayments';
import { useAuth } from '../../../../contexts/AuthContext';

interface Payment { created_at: string; plan_name: string | null; amount: number | null; method: string | null; receipt: string | null; period_start: string | null; period_end: string | null }
interface Request { created_at: string; plan_name: string | null; amount: number | null; status: string; method: string | null }
interface SubscriptionSection { payments: Payment[]; requests: Request[] }

/** «الاشتراك والمدفوعات»: where it stands (the header holds its buttons), what was paid, what was asked for. */
export default function SubscriptionTab({ page }: { page: TenantPageData }) {
  const { t, i18n } = useTranslation();
  const { userRole } = useAuth();
  const seesPayments = userRole === 'super_admin' || userRole === 'billing_admin';
  const q = useTenantSection<SubscriptionSection>(page.tenant.id, 'subscription');
  const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'medium' }) : '—');
  const method = (m: string | null) => (m ? t(`saas.console.payment_method.${m}`, { defaultValue: m }) : '—');

  return (
    <div className="grid gap-4 main-1024:grid-cols-3">
      <SubscriptionCard page={page} />
      <div className="main-1024:col-span-2 space-y-4">
        <section className="bg-surface rounded-2xl border border-border p-5" data-payments>
          <h2 className="text-base font-black text-content">{t('saas.tenant_page.subscription.payments')}</h2>
          <SectionState q={q} empty={!q.data?.payments.length} emptyText={t('saas.tenant_page.subscription.no_payments')}>
            <ul className="mt-2 divide-y divide-border">
              {q.data?.payments.map((p, i) => (
                <li key={`${p.created_at}-${i}`} className="py-2.5 flex flex-wrap justify-between gap-2 text-sm">
                  <div>
                    <p className="font-black text-content">{p.plan_name || '—'}</p>
                    <p className="font-bold text-content-muted">{date(p.created_at)} · {method(p.method)}{p.receipt ? ` · ${p.receipt}` : ''}</p>
                    {(p.period_start || p.period_end) && <p className="text-sm font-bold text-content-muted">{date(p.period_start)} ← {date(p.period_end)}</p>}
                  </div>
                  <span className="font-black text-content">{p.amount != null ? <PriceDisplay amount={Number(p.amount)} /> : '—'}</span>
                </li>
              ))}
            </ul>
          </SectionState>
        </section>
        {seesPayments && (
          <section className="bg-surface rounded-2xl border border-border p-5 space-y-3" data-online-section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-content">{t('saas.payments.title')}</h2>
              <MoyasarMode />
            </div>
            <RenewalLinkButton tenantId={page.tenant.id} phone={page.tenant.phone} />
            <OnlinePaymentsList tenantId={page.tenant.id} />
            <p className="text-sm font-bold text-content-muted">{t('saas.payments.refund_help')}</p>
          </section>
        )}
        <section className="bg-surface rounded-2xl border border-border p-5" data-requests>
          <h2 className="text-base font-black text-content">{t('saas.tenant_page.subscription.requests')}</h2>
          <SectionState q={q} empty={!q.data?.requests.length} emptyText={t('saas.tenant_page.subscription.no_requests')}>
            <ul className="mt-2 divide-y divide-border">
              {q.data?.requests.map((r, i) => (
                <li key={`${r.created_at}-${i}`} className="py-2.5 flex flex-wrap justify-between gap-2 text-sm">
                  <div>
                    <p className="font-black text-content">{r.plan_name || '—'}</p>
                    <p className="font-bold text-content-muted">{date(r.created_at)} · {method(r.method)}</p>
                  </div>
                  <div className="text-end">
                    <p className="font-black text-content">{r.amount != null ? <PriceDisplay amount={Number(r.amount)} /> : '—'}</p>
                    <p className="text-sm font-bold text-content-muted">{t(`saas.tenant_page.request_status.${r.status}`, { defaultValue: r.status })}</p>
                  </div>
                </li>
              ))}
            </ul>
          </SectionState>
        </section>
      </div>
    </div>
  );
}
