import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { cn } from '../../lib/utils';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { ResponsiveTable } from '../ui/ResponsiveTable';
import { limitText } from '../../utils/planValidation';
import { logAdminAction } from '../../services/adminActionLog';
import PlanFormModal from './PlanFormModal';
import { planPriceText } from './DashboardFinancials';
import type { AdminPlan } from './adminData';

/**
 * «الباقات» (seen-superadmin-audit-2026-12-10-task.md, phase 2 item 11): the
 * state is a badge and a separate switch that asks first; the edit and delete
 * buttons say which plan; a limit of 0 reads «بلا حد».
 */
export default function DashboardPlans({ plans, onChanged }: { plans: AdminPlan[]; onChanged: () => void }) {
  const { t } = useTranslation();
  const { success, error: showError, handleError } = useToast();
  const { confirm } = useConfirm();
  const [mode, setMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<AdminPlan | null>(null);
  const free = plans.find((p) => p.price === 0) ?? null;

  const toggle = async (plan: AdminPlan) => {
    const next = !plan.isActive;
    const ok = await confirm({
      description: next ? t('saas.console.plans.confirm_on', { name: plan.name }) : t('saas.console.plans.confirm_off', { name: plan.name }),
      danger: !next,
    });
    if (!ok) return;
    const { error } = await supabase.from('plans').update({ is_active: next }).eq('id', plan.id);
    if (error) {
      handleError(error, t('saas.plans_toggle_failed'));
      return;
    }
    void logAdminAction('update_plan', `${plan.id} (${plan.name}): is_active -> ${next}`);
    success(t('saas.plans_toggle_success'));
    onChanged();
  };

  const remove = async (plan: AdminPlan) => {
    const { count, error: countError } = await supabase.from('tenants').select('id', { count: 'exact', head: true }).eq('plan_id', plan.id);
    if (countError) {
      handleError(countError, t('saas.plan_delete_failed'));
      return;
    }
    if ((count || 0) > 0) {
      showError(t('saas.plan_delete_blocked', { count }));
      return;
    }
    if (!(await confirm({ description: t('saas.plan_delete_confirm', { name: plan.name }), danger: true }))) return;
    const { error } = await supabase.from('plans').delete().eq('id', plan.id);
    if (error) {
      handleError(error, t('saas.plan_delete_failed'));
      return;
    }
    void logAdminAction('update_plan', `${plan.id} (${plan.name}): deleted`);
    success(t('saas.plan_delete_success'));
    onChanged();
  };

  const status = (plan: AdminPlan) => (
    <div className="flex items-center gap-3">
      <span className={cn('px-3 py-1 rounded-full text-sm font-black whitespace-nowrap', plan.isActive ? 'bg-[var(--seen-success-bg)] text-success' : 'bg-surface-muted text-content-muted')}>
        {plan.isActive ? t('saas.plans_status_active') : t('saas.plans_status_inactive')}
      </span>
      <button type="button" role="switch" aria-checked={plan.isActive} onClick={() => void toggle(plan)}
        aria-label={t('saas.console.plans.switch', { name: plan.name })}
        className={cn('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors', plan.isActive ? 'bg-success' : 'bg-border')}>
        <span className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition-transform', plan.isActive ? 'ltr:translate-x-6 rtl:-translate-x-6' : 'ltr:translate-x-1 rtl:-translate-x-1')} />
      </button>
    </div>
  );

  const buttons = (plan: AdminPlan) => (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => { setEditing(plan); setMode('edit'); }} aria-label={t('saas.console.plans.edit', { name: plan.name })}
        className="p-2.5 text-content-muted hover:text-content bg-surface-muted hover:bg-border rounded-xl">
        <Settings size={16} />
      </button>
      <button type="button" onClick={() => void remove(plan)} aria-label={t('saas.console.plans.delete', { name: plan.name })}
        className="p-2.5 text-content-muted hover:text-danger bg-surface-muted hover:bg-danger/10 rounded-xl">
        <X size={16} />
      </button>
    </div>
  );

  const unlimited = t('saas.console.unlimited');

  return (
    <div className="space-y-4">
      <div className="bg-surface p-5 rounded-2xl border border-border flex flex-col main-640:flex-row main-640:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-black text-content">{t('saas.plans_tab_title')}</h3>
          <p className="text-content-muted font-bold text-sm mt-1">{t('saas.plans_tab_subtitle')}</p>
        </div>
        <button type="button" onClick={() => setMode('create')} className="min-h-11 bg-brand text-white px-5 rounded-xl font-bold text-sm hover:bg-brand/90">
          {t('saas.plans_new_button')}
        </button>
      </div>

      <div className="bg-surface rounded-2xl border border-border" data-plans-table>
        <ResponsiveTable
          label={t('saas.plans_tab_title')}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface-muted text-sm font-black text-content-muted border-b border-border">
                  <th className="p-4 text-start">{t('saas.plans_col_name')}</th>
                  <th className="p-4 text-start">{t('saas.plans_col_price')}</th>
                  <th className="p-4 text-center">{t('saas.plans_col_max_staff')}</th>
                  <th className="p-4 text-center">{t('saas.plans_col_max_orders')}</th>
                  <th className="p-4 text-center">{t('saas.plans_col_features')}</th>
                  <th className="p-4 text-start">{t('saas.plans_col_status')}</th>
                  <th className="p-4 text-start">{t('saas.plans_col_actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {plans.map((plan) => (
                  <tr key={plan.id} data-plan-row={plan.id}>
                    <td className="p-4 font-bold text-content">{plan.name}</td>
                    <td className="p-4 font-bold text-content">{planPriceText(plan, t)}</td>
                    <td className="p-4 text-center font-bold">{limitText(plan.maxStaff, unlimited)}</td>
                    <td className="p-4 text-center font-bold">{limitText(plan.maxOrders, unlimited)}</td>
                    <td className="p-4 text-center text-content-muted font-bold">{plan.features.length}</td>
                    <td className="p-4">{status(plan)}</td>
                    <td className="p-4">{buttons(plan)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
          cards={
            <ul className="divide-y divide-border">
              {plans.map((plan) => (
                <li key={plan.id} data-plan-card={plan.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-black text-content">{plan.name}</div>
                      <div className="text-sm font-bold text-content-muted">{planPriceText(plan, t)}</div>
                    </div>
                    {buttons(plan)}
                  </div>
                  <div className="text-sm font-bold text-content-muted">
                    {t('saas.plans_col_max_staff')}: {limitText(plan.maxStaff, unlimited)} · {t('saas.plans_col_max_orders')}: {limitText(plan.maxOrders, unlimited)}
                  </div>
                  {status(plan)}
                </li>
              ))}
            </ul>
          }
        />
      </div>

      {mode && (
        <PlanFormModal
          mode={mode}
          plan={mode === 'edit' ? editing?.raw ?? null : null}
          freePlan={free && free.id !== editing?.id ? { maxStaff: free.maxStaff, maxOrders: free.maxOrders } : null}
          onClose={() => { setMode(null); setEditing(null); }}
          onSaved={onChanged}
        />
      )}
    </div>
  );
}
