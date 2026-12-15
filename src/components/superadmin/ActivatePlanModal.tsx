import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { FormField, FormRow } from '../ui/FormField';
import { SmartSelect } from '../ui/SmartSelect';
import { monthlyEquivalent } from '../../lib/saasRevenue';
import type { AdminPlan } from './adminData';
import { NumberField } from '../ui/NumberField';

/**
 * «تفعيل أو تجديد باقة» (seen-superadmin-audit-2026-12-10-task.md, phase 1 item 6):
 * one window for activating, renewing and changing a shop's plan, from
 * «إدارة المشتركين» and from «التراخيص». The server (admin_activate_plan)
 * moves the dates from the plan's own period, records the payment in Seen's
 * ledger when there is an amount, and logs it with the reason.
 */
export const PAYMENT_METHODS = ['bank_transfer', 'cash', 'card'] as const;

export interface ActivatePlanModalProps {
  isOpen: boolean;
  tenant: { id: string; name: string; planId?: string | null };
  plans: AdminPlan[];
  onClose: () => void;
  onDone: (result: { planId: string; subscriptionEndDate: string | null }) => void;
}

const inputClass = 'w-full h-12 rounded-xl border border-border bg-surface px-4 text-base font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30';

export default function ActivatePlanModal({ isOpen, tenant, plans, onClose, onDone }: ActivatePlanModalProps) {
  const { t } = useTranslation();
  const choices = useMemo(() => plans.filter((p) => p.isActive), [plans]);
  const firstPaid = choices.find((p) => p.price > 0) ?? choices[0];

  const [planId, setPlanId] = useState(firstPaid?.id ?? '');
  const plan = choices.find((p) => p.id === planId);
  const [amount, setAmount] = useState(String(firstPaid?.price ?? 0));
  const [method, setMethod] = useState<string>('bank_transfer');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPlanId(firstPaid?.id ?? '');
    setAmount(String(firstPaid?.price ?? 0));
    setMethod('bank_transfer');
    setReason('');
    setError(null);
  }, [isOpen, firstPaid?.id, firstPaid?.price]);

  const choosePlan = (id: string) => {
    setPlanId(id);
    setAmount(String(choices.find((p) => p.id === id)?.price ?? 0));
  };

  const isPaid = (plan?.price ?? 0) > 0;

  const submit = async () => {
    if (!plan) return;
    if (!reason.trim()) {
      setError(t('saas.console.activate.reason_required'));
      return;
    }
    const value = isPaid ? Number(amount) : 0;
    if (amount.trim() === '' || !Number.isFinite(value) || value < 0) {
      setError(t('saas.console.activate.amount_invalid'));
      return;
    }
    setSaving(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_activate_plan', {
      p_tenant_id: tenant.id,
      p_plan_id: plan.id,
      p_amount: value,
      p_reason: reason.trim(),
      p_payment_method: method,
    });
    setSaving(false);
    if (rpcError) {
      console.warn('[activate plan]', rpcError);
      setError(t('saas.console.activate.failed'));
      return;
    }
    const end = (data as { subscription_end_date?: string | null } | null)?.subscription_end_date ?? null;
    onDone({ planId: plan.id, subscriptionEndDate: end });
  };

  const planLabel = (p: AdminPlan) =>
    p.price > 0
      ? p.billingPeriod === 'year'
        ? t('saas.console.plan_price_year', { name: p.name, price: p.price, monthly: monthlyEquivalent(p.price, 'year') })
        : t('saas.console.plan_price_month', { name: p.name, price: p.price })
      : t('saas.console.plan_free', { name: p.name });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title={t('saas.console.activate.title', { name: tenant.name })}
      footer={
        <div className="flex gap-3 justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common.cancel')}</Button>
          <Button onClick={submit} loading={saving}>{t('saas.console.activate.submit')}</Button>
        </div>
      }
    >
      <div className="space-y-4" data-activate-plan>
        <FormRow columns={1}>
          <FormField label={t('saas.console.activate.plan')} required>
            {(id) => (
              <SmartSelect id={id} value={planId} onChange={choosePlan} options={choices.map((p) => ({ value: p.id, label: planLabel(p) }))} className="w-full rounded-xl" />
            )}
          </FormField>
        </FormRow>
        {isPaid && (
          <FormRow columns={2}>
            <FormField label={t('saas.console.activate.amount')} required help={t('saas.console.activate.amount_help')}>
              {(id, describedBy) => (
                <NumberField id={id} aria-describedby={describedBy} kind="money" value={amount === '' ? null : Number(amount)} onValueChange={(n) => setAmount(n === null ? '' : String(n))} className={inputClass} />
              )}
            </FormField>
            <FormField label={t('saas.console.activate.method')}>
              {(id) => (
                <SmartSelect id={id} value={method} onChange={setMethod} className="w-full rounded-xl"
                  options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(`saas.console.payment_method.${m}`) }))} />
              )}
            </FormField>
          </FormRow>
        )}
        <FormRow columns={1}>
          <FormField label={t('saas.console.activate.reason')} required>
            {(id, describedBy) => (
              <textarea id={id} aria-describedby={describedBy} rows={2} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder={t('saas.console.activate.reason_placeholder')}
                className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30" />
            )}
          </FormField>
        </FormRow>
        {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
