import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import { formatCurrency } from '../../lib/utils';
import { getFriendlyErrorMessage } from '../../lib/appErrors';
import { explainOr } from '../../lib/userFacingError';
import { previewCoupon, type CouponPreview } from '../../services/couponService';
import { createSubscriptionRequest } from '../../services/subscriptionRequestService';
import type { BillingTenant } from './subscriptionState';

const MAX_PROOF_BYTES = 5 * 1024 * 1024;

/** The bank transfer's request: its proof, reference, coupon and note, sent as before the redesign. */
export function useTransferRequest({ tenantId, tenant, planId, onSent }: { tenantId: string; tenant: BillingTenant; planId: string; onSent: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [code, setCodeText] = useState('');
  const [coupon, setCoupon] = useState<CouponPreview | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [proof, setProof] = useState<{ name: string; type: string; url: string } | null>(null);
  const [sending, setSending] = useState(false);

  const forgetCoupon = () => { setCoupon(null); setCouponError(null); };
  // A coupon can be for one plan only: another plan needs another check.
  useEffect(forgetCoupon, [planId]);

  const attach = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_PROOF_BYTES) { toast.error(t('billing.file_too_large')); return; }
    const reader = new FileReader();
    reader.onloadend = () => setProof({ name: file.name, type: file.type, url: reader.result as string });
    reader.readAsDataURL(file);
  };

  const checkCoupon = async () => {
    if (!code.trim() || checking) return;
    setChecking(true);
    forgetCoupon();
    try { setCoupon(await previewCoupon(code.trim(), tenantId, planId)); } catch (err) { setCouponError(getFriendlyErrorMessage(err)); } finally { setChecking(false); }
  };

  const submit = async () => {
    if (sending) return;
    if (!proof && !reference.trim()) { toast.error(t('billing.proof_required_alert')); return; }
    setSending(true);
    try {
      const sent = await createSubscriptionRequest({
        tenant_id: tenantId, tenant_name: tenant.name || 'سين', tenant_email: tenant.owner_email || '', plan_id: planId, payment_method: 'bank_transfer',
        proof_url: proof?.url ?? null, reference_no: reference.trim() || null, notes: notes.trim() || null, coupon_code: code.trim() || null,
      });
      toast.success(sent.discount_amount > 0
        ? t('billing.request_sent_success_discounted', { original: formatCurrency(sent.original_amount), discount: formatCurrency(sent.discount_amount), amount: formatCurrency(sent.amount) })
        : t('billing.request_sent_success'));
      onSent();
    } catch (err) {
      toast.error(explainOr(err, t('billing.request_submit_error')));
    } finally { setSending(false); }
  };

  return {
    reference, setReference, notes, setNotes, code, setCode: (v: string) => { setCodeText(v); forgetCoupon(); }, coupon, couponError, checking, checkCoupon,
    proof, attach, removeProof: () => setProof(null), sending, submit,
  };
}
export type TransferRequest = ReturnType<typeof useTransferRequest>;
