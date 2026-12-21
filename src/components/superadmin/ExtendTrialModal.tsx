import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { FormField, FormRow } from '../ui/FormField';
import { NumberField } from '../ui/NumberField';

/**
 * «تمديد التجربة» (seen-superadmin-audit-2026-12-10-task.md, phase 1 item 8):
 * a trial only (running or ended), by 1 to 90 days, with a reason the server
 * logs (admin_extend_trial). A paid shop is renewed from «تفعيل أو تجديد باقة».
 */
export const EXTEND_MIN_DAYS = 1;
export const EXTEND_MAX_DAYS = 90;

export interface ExtendTrialModalProps {
  isOpen: boolean;
  tenant: { id: string; name: string };
  onClose: () => void;
  onDone: (result: { trialEndsAt: string | null }) => void;
}

const fieldClass = 'w-full rounded-xl border border-border bg-surface px-4 text-base font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30';

export default function ExtendTrialModal({ isOpen, tenant, onClose, onDone }: ExtendTrialModalProps) {
  const { t } = useTranslation();
  const [days, setDays] = useState('14');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDays('14');
    setReason('');
    setError(null);
  }, [isOpen]);

  const submit = async () => {
    if (!reason.trim()) {
      setError(t('saas.console.extend.reason_required'));
      return;
    }
    const n = Number(days);
    if (days.trim() === '' || !Number.isInteger(n) || n < EXTEND_MIN_DAYS || n > EXTEND_MAX_DAYS) {
      setError(t('saas.console.extend.days_invalid', { min: EXTEND_MIN_DAYS, max: EXTEND_MAX_DAYS }));
      return;
    }
    setSaving(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_extend_trial', { p_tenant_id: tenant.id, p_days: n, p_reason: reason.trim() });
    setSaving(false);
    if (rpcError) {
      console.warn('[extend trial]', rpcError);
      setError(t('saas.console.extend.failed'));
      return;
    }
    onDone({ trialEndsAt: (data as { trial_ends_at?: string | null } | null)?.trial_ends_at ?? null });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('saas.console.extend.title', { name: tenant.name })}
      footer={
        <div className="flex gap-3 justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common.cancel')}</Button>
          <Button onClick={submit} loading={saving}>{t('saas.console.extend.submit')}</Button>
        </div>
      }
    >
      <div className="space-y-4" data-extend-trial>
        <FormRow columns={1}>
          <FormField label={t('saas.console.extend.days')} required help={t('saas.console.extend.days_help', { min: EXTEND_MIN_DAYS, max: EXTEND_MAX_DAYS })}>
            {/* A NumberField; days outside EXTEND_MIN_DAYS..EXTEND_MAX_DAYS are refused on saving, with the message. */}
            {(id, describedBy) => (
              <NumberField id={id} aria-describedby={describedBy} kind="integer" keepZero
                value={days === '' ? null : Number(days)} onValueChange={(n) => setDays(n === null ? '' : String(n))} className={`${fieldClass} h-12`} />
            )}
          </FormField>
        </FormRow>
        <FormRow columns={1}>
          <FormField label={t('saas.console.extend.reason')} required>
            {(id, describedBy) => (
              <textarea id={id} aria-describedby={describedBy} rows={2} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder={t('saas.console.extend.reason_placeholder')} className={`${fieldClass} py-3`} />
            )}
          </FormField>
        </FormRow>
        {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
