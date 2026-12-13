import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { cn, dateText } from '../../lib/utils';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { PriceDisplay } from '../PriceDisplay';
import { ResponsiveTable } from '../ui/ResponsiveTable';
import { Coupon, deleteCoupon, fetchCoupons, setCouponActive } from '../../services/couponService';
import CouponFormModal from './CouponFormModal';
import type { AdminPlan } from './adminData';
import type { Tenant } from '../../types';

/** «كوبونات الخصم» -- taken out of SuperAdminDashboard.tsx as it was (seen-superadmin-audit-2026-12-10-task.md). */
export default function DashboardCoupons({ tenants, plans }: { tenants: Tenant[]; plans: AdminPlan[] }) {
  const { t } = useTranslation();
  const { success, handleError } = useToast();
  const { confirm } = useConfirm();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [open, setOpen] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCoupons(await fetchCoupons());
    } catch (e) {
      console.error('Error fetching coupons:', e);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const toggle = async (coupon: Coupon) => {
    setUpdatingId(coupon.id);
    try {
      await setCouponActive(coupon.id, !coupon.is_active);
      success(t('saas.coupon_toggle_success'));
      await load();
    } catch (err) {
      handleError(err, t('saas.coupon_toggle_failed'));
    } finally {
      setUpdatingId(null);
    }
  };

  const remove = async (coupon: Coupon) => {
    if (!(await confirm({ description: t('saas.coupon_delete_confirm', { code: coupon.code }), danger: true }))) return;
    setUpdatingId(coupon.id);
    try {
      await deleteCoupon(coupon.id);
      success(t('saas.coupon_delete_success'));
      await load();
    } catch (err) {
      handleError(err, t('saas.coupon_delete_failed'));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-surface p-5 rounded-2xl border border-border flex flex-col main-640:flex-row main-640:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-black text-content">{t('saas.coupons_tab_title')}</h3>
          <p className="text-content-muted font-bold text-sm mt-1">{t('saas.coupons_tab_subtitle')}</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 bg-brand text-white px-5 rounded-xl font-bold text-sm hover:bg-brand/90">
          {t('saas.coupons_new_button')}
        </button>
      </div>

      <div className="bg-surface rounded-2xl border border-border">
        <ResponsiveTable
          label={t('saas.coupons_tab_title')}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface-muted text-sm font-black text-content-muted border-b border-border">
                  <th className="p-4 text-start">{t('saas.coupons_col_code')}</th>
                  <th className="p-4 text-center">{t('saas.coupons_col_discount')}</th>
                  <th className="p-4 text-center">{t('saas.coupons_col_restriction')}</th>
                  <th className="p-4 text-center">{t('saas.coupons_col_usage')}</th>
                  <th className="p-4 text-center">{t('saas.coupons_col_expiry')}</th>
                  <th className="p-4 text-center">{t('saas.plans_col_status')}</th>
                  <th className="p-4 text-center">{t('saas.plans_col_actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {coupons.length === 0 && (
                  <tr><td colSpan={7} className="p-10 text-center text-content-muted font-bold text-sm">{t('saas.coupons_empty')}</td></tr>
                )}
                {coupons.map((coupon) => {
                  const shop = coupon.restricted_tenant_id ? tenants.find((tn) => tn.id === coupon.restricted_tenant_id) : null;
                  const plan = coupon.plan_id ? plans.find((p) => p.id === coupon.plan_id) : null;
                  const expired = !!coupon.expires_at && new Date(coupon.expires_at) < new Date();
                  return (
                    <tr key={coupon.id}>
                      <td className="p-4 font-black text-content"><bdi dir="ltr">{coupon.code}</bdi></td>
                      <td className="p-4 text-center text-brand font-black">
                        {coupon.discount_type === 'percentage' ? `${coupon.discount_value}%` : <PriceDisplay amount={coupon.discount_value} />}
                      </td>
                      <td className="p-4 text-center text-sm font-bold text-content-muted">
                        {shop ? shop.name : t('saas.coupons_restriction_any_tenant')}
                        {plan && <span className="block text-sm mt-0.5">{plan.name}</span>}
                      </td>
                      <td className="p-4 text-center">{coupon.redemption_count}{coupon.max_redemptions != null ? ` / ${coupon.max_redemptions}` : ''}</td>
                      <td className={cn('p-4 text-center text-sm font-bold', expired ? 'text-danger' : 'text-content-muted')}>
                        {coupon.expires_at ? dateText(coupon.expires_at) : t('saas.coupons_no_expiry')}
                      </td>
                      <td className="p-4 text-center">
                        <button type="button" onClick={() => void toggle(coupon)} disabled={updatingId === coupon.id}
                          className={cn('px-3 py-1 rounded-full text-sm font-black disabled:opacity-50', coupon.is_active ? 'bg-[var(--seen-success-bg)] text-success' : 'bg-[var(--seen-danger-bg)] text-danger')}>
                          {coupon.is_active ? t('saas.plans_status_active') : t('saas.plans_status_inactive')}
                        </button>
                      </td>
                      <td className="p-4 text-center">
                        <button type="button" onClick={() => void remove(coupon)} disabled={updatingId === coupon.id}
                          aria-label={t('saas.console.coupon_delete', { code: coupon.code })}
                          className="p-2.5 text-content-muted hover:text-danger bg-surface-muted hover:bg-danger/10 rounded-xl disabled:opacity-50">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          }
        />
      </div>

      {open && <CouponFormModal tenants={tenants} plans={plans} onClose={() => setOpen(false)} onSaved={() => void load()} />}
    </div>
  );
}
