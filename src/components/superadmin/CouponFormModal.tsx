import { useState } from 'react';
import { Tenant } from '../../types';
import { X } from 'lucide-react';
import { SmartSelect } from '../ui/SmartSelect';
import { motion } from 'motion/react';
import { useToast } from '../../contexts/ToastContext';
import { useTranslation } from 'react-i18next';
import { createCoupon } from '../../services/couponService';
import { NumberField } from '../ui/NumberField';

/** الموظف (سوبر أدمن) يُنشئ كوبون خصم ليُعطيه لعميل عند التفاوض على
 * اشتراكه -- إما عام (restrictedTenantId فارغ) أو مخصَّص لتاجر واحد بعينه.
 * التحقق النهائي (الصلاحية، الحد، تاريخ الانتهاء) يحدث دوماً في
 * create_subscription_request على الخادم؛ هذا النموذج تحقق أساسي فقط. */
const CouponFormModal = ({
  tenants,
  plans,
  onClose,
  onSaved,
}: {
  tenants: Tenant[];
  plans: any[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { t } = useTranslation();
  const { success: toastSuccess, handleError: toastHandleError } = useToast();

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [restrictedTenantId, setRestrictedTenantId] = useState('');
  const [planId, setPlanId] = useState('');
  const [maxRedemptions, setMaxRedemptions] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const discountTypeOptions = [
    { value: 'percentage', label: t('saas.coupon_field_type_percentage', 'نسبة %') },
    { value: 'fixed', label: t('saas.coupon_field_type_fixed', 'مبلغ ثابت (ر.س)') },
  ];
  const tenantOptions = [
    { value: '', label: t('saas.coupons_restriction_any_tenant', 'أي تاجر (كوبون عام)') },
    ...tenants.filter((tn) => !tn.trashedAt).map((tn) => ({ value: tn.id, label: tn.name })),
  ];
  const planOptions = [
    { value: '', label: t('saas.coupon_field_plan_any', 'كل الباقات') },
    ...plans.map((p) => ({ value: p.id, label: p.name })),
  ];

  const handleSubmit = async () => {
    const value = Number(discountValue);
    if (!value || value <= 0) {
      setError(t('saas.coupon_error_value_required', 'أدخل قيمة خصم أكبر من صفر'));
      return;
    }
    if (discountType === 'percentage' && value > 100) {
      setError(t('saas.coupon_error_percentage_max', 'نسبة الخصم لا يمكن أن تتجاوز 100%'));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await createCoupon({
        code: code.trim() || undefined,
        discount_type: discountType,
        discount_value: value,
        restricted_tenant_id: restrictedTenantId || null,
        plan_id: planId || null,
        max_redemptions: maxRedemptions ? Number(maxRedemptions) : null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        notes: notes.trim() || null,
      });
      toastSuccess(t('saas.coupon_create_success', 'تم إنشاء الكوبون'));
      onSaved();
      onClose();
    } catch (err) {
      toastHandleError(err, t('saas.coupon_create_failed', 'تعذّر إنشاء الكوبون'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-2 main-640:p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose} />
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-lg rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="p-4 main-640:p-6 border-b border-border flex justify-between items-center bg-surface-muted/50">
          <h2 className="text-lg font-black text-content">{t('saas.coupon_modal_title', 'كوبون خصم جديد')}</h2>
          <button aria-label={t('common.close')} onClick={onClose} className="p-2 hover:bg-surface rounded-full transition-colors min-w-11 min-h-11 inline-flex items-center justify-center">
            <X size={20} className="text-content-muted" />
          </button>
        </div>

        <div className="p-4 main-640:p-6 space-y-4 overflow-y-auto">
          <div className="space-y-1.5">
            <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_code', 'الكود')}</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('saas.coupon_field_code_placeholder', 'اتركه فارغاً لإنشاء كود تلقائي')}
              className="w-full bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm font-bold outline-none dir-ltr text-left"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_discount_type', 'نوع الخصم')}</label>
              <SmartSelect options={discountTypeOptions} value={discountType} onChange={(v) => setDiscountType(v as 'percentage' | 'fixed')} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_discount_value', 'القيمة')}</label>
              <NumberField
                kind="money"
                value={discountValue === '' ? null : Number(discountValue)}
                onValueChange={(n) => setDiscountValue(n === null ? '' : String(n))}
                className="w-full bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm font-bold outline-none"
              />
            </div>
          </div>
          {error && <p className="text-sm text-danger font-bold">{error}</p>}

          <div className="space-y-1.5">
            <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_tenant', 'مخصَّص لتاجر (اختياري)')}</label>
            <SmartSelect options={tenantOptions} value={restrictedTenantId} onChange={setRestrictedTenantId} searchPlaceholder={t('common.search')} />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_plan', 'مخصَّص لباقة (اختياري)')}</label>
            <SmartSelect options={planOptions} value={planId} onChange={setPlanId} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_max_redemptions', 'الحد الأقصى للاستخدام')}</label>
              <NumberField
                kind="integer"
                value={maxRedemptions === '' ? null : Number(maxRedemptions)}
                onValueChange={(n) => setMaxRedemptions(n === null ? '' : String(n))}
                placeholder={t('saas.coupon_field_unlimited', 'بلا حد')}
                className="w-full bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm font-bold outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_expiry', 'تاريخ الانتهاء')}</label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm font-bold outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-black text-content-muted uppercase">{t('saas.coupon_field_notes', 'ملاحظة داخلية (اختياري)')}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('saas.coupon_field_notes_placeholder', 'مثال: خصم مكالمة مع فاطمة - عرض رمضان')}
              className="w-full bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm font-bold outline-none resize-none"
            />
          </div>
        </div>

        <div className="sticky bottom-0 shrink-0 p-4 main-640:p-6 border-t border-border bg-surface flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-surface-muted text-content hover:bg-surface border border-border rounded-xl font-bold text-sm transition-all cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="px-6 py-2.5 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-brand/20 cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {t('saas.coupon_save', 'إنشاء الكوبون')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default CouponFormModal;
