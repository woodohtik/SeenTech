import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Store } from 'lucide-react';
import { ResponsiveTable } from '../ui/ResponsiveTable';
import { PhoneText } from '../ui/PhoneText';
import { SubscriptionStateBadge } from './SubscriptionStateBadge';
import { ShopFlags } from './ShopListParts';
import type { ShopRow } from './shopRows';
import type { Tenant } from '../../types';

/**
 * The shops of «إدارة المشتركين» (seen-superadmin-audit-2026-12-10-task.md,
 * phases 2-3): the real subscription state in a badge, the flags beside the
 * name, the plan on one line, the phone left to right, and cards where the
 * content is narrower than 900px (taken out of AdminTailors.tsx, as is).
 *
 * seen-admin-tenant-page-task.md: a shop opens its page, /admin/tailors/:id, through a real link
 * (so «open in a new tab» works), carrying the list's search and filters for the way back. The
 * four buttons a row had (view, edit, disable, trash) are on the page now (question 3).
 */
export interface SubscriberListProps {
  rows: ShopRow[];
  planName: (planId: string) => string;
  verticalName: (key?: string | null) => string;
}

export const shopPath = (tenant: Pick<Tenant, 'id'>) => `/admin/tailors/${tenant.id}`;

export default function SubscriberList({ rows, planName, verticalName }: SubscriberListProps) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const navigate = useNavigate();
  const back = { back: search };

  const shopName = (row: ShopRow) => (
    <div className="flex items-center gap-3 min-w-[14rem]">
      <div className="w-11 h-11 bg-surface-muted rounded-xl flex items-center justify-center shrink-0 border border-border overflow-hidden">
        {row.tenant.logoUrl ? <img src={row.tenant.logoUrl} alt="" className="w-full h-full object-cover" /> : <Store className="text-brand/40" size={22} />}
      </div>
      <div className="min-w-0">
        <Link to={shopPath(row.tenant)} state={back} className="font-black text-content hover:text-brand hover:underline text-start" data-shop-link>
          {row.tenant.name}
        </Link>
        <ShopFlags row={row} />
      </div>
    </div>
  );

  const contact = (tenant: Tenant) => (
    <div className="min-w-0">
      <bdi dir="ltr" className="block text-sm font-bold text-content truncate">{tenant.ownerEmail}</bdi>
      <PhoneText value={tenant.phone} className="block text-sm text-brand font-black mt-0.5" />
    </div>
  );

  const plan = (tenant: Tenant) => (
    <span className="inline-block whitespace-nowrap rounded-full border border-brand/10 bg-brand/5 px-3 py-1 text-sm font-black text-brand">
      {planName(tenant.planId)}
    </span>
  );

  const vertical = (tenant: Tenant) => (
    <span className="inline-block whitespace-nowrap rounded-full border border-border bg-surface-muted px-3 py-1 text-sm font-black text-content">
      {verticalName((tenant as { vertical?: string }).vertical)}
    </span>
  );

  if (rows.length === 0) {
    return <div className="bg-surface rounded-2xl border border-border p-10 text-center text-content-muted font-bold">{t('saas.console.no_shops')}</div>;
  }

  return (
    <div className="bg-surface rounded-2xl border border-border shadow-sm" data-subscriber-list>
      {/* Six columns need about 1225px: cards until the column has 1280 (golden 29 at 1366px). */}
      <ResponsiveTable
        breakpoint="2xl"
        label={t('saas.tenants.approved_shops')}
        table={
          <table className="w-full text-start">
            <thead className="bg-surface-muted text-content-muted text-sm font-black border-b border-border">
              <tr>
                <th className="px-5 py-4 text-start">{t('saas.tenants.col_shop')}</th>
                <th className="px-5 py-4 text-start">{t('saas.tenants.col_vertical')}</th>
                <th className="px-5 py-4 text-start">{t('saas.tenants.col_owner_contact')}</th>
                <th className="px-5 py-4 text-start">{t('saas.tenants.col_plan')}</th>
                <th className="px-5 py-4 text-start">{t('common.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.tenant.id} data-shop-row={row.tenant.id} onClick={(e) => {
                  // The name is the link; the rest of the row opens the same page.
                  if (!(e.target as HTMLElement).closest('a')) navigate(shopPath(row.tenant), { state: back });
                }} className="hover:bg-surface-muted/30 cursor-pointer">
                  <td className="px-5 py-4 whitespace-normal">{shopName(row)}</td>
                  <td className="px-5 py-4">{vertical(row.tenant)}</td>
                  <td className="px-5 py-4 max-w-[16rem]">{contact(row.tenant)}</td>
                  <td className="px-5 py-4">{plan(row.tenant)}</td>
                  <td className="px-5 py-4"><SubscriptionStateBadge info={row.info} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        }
        cards={
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.tenant.id} data-shop-card={row.tenant.id} className="p-4 space-y-3 cursor-pointer hover:bg-surface-muted/30"
                onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) navigate(shopPath(row.tenant), { state: back }); }}>
                {shopName(row)}
                {contact(row.tenant)}
                <div className="flex flex-wrap items-center gap-2">
                  {plan(row.tenant)}
                  {vertical(row.tenant)}
                  <SubscriptionStateBadge info={row.info} />
                </div>
              </li>
            ))}
          </ul>
        }
      />
    </div>
  );
}
