import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { getFriendlyErrorMessage } from '../lib/appErrors';
import { cn, formatCurrency, dateText } from '../lib/utils';
import { 
  CreditCard, 
  Zap, 
  CheckCircle2, 
  Sparkles, 
  AlertCircle, 
  RefreshCw, 
  ShieldCheck, 
  Plus, 
  Upload, 
  FileImage, 
  X, 
  Clock, 
  Copy, 
  Check, 
  HelpCircle,
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronUp,
  Download,
  Lock,
  Tag
} from 'lucide-react';
import { supabase } from '../lib/supabase/client';
import { PriceDisplay } from './PriceDisplay';
import { isTrialPlanId } from '../utils/planTrial';
import { createSubscriptionRequest, fetchMySubscriptionRequests, SubscriptionRequest } from '../services/subscriptionRequestService';
import { previewCoupon, CouponPreview } from '../services/couponService';
import { getBankTransferSettings, DEFAULT_BANK_TRANSFER_SETTINGS, BankTransferSettings } from '../services/bankTransferService';
import { useToast } from '../contexts/ToastContext';
import { printSubscriptionReceipt, subscriptionReceiptHtml, type SubscriptionPayment } from '../lib/subscriptionReceipt';
import { exportTenantData } from '../services/tenantExportService';
import { useAuth } from '../contexts/AuthContext';
import { SUPPORT_EMAIL } from '../constants/support';
import { planNameText, planFeatureText } from '../utils/planText';
import { isRtlLang, localeOf } from '../lib/direction';
import { explainOr } from '../lib/userFacingError';

interface BillingSettingsProps {
  tenantId: string;
}

export default function BillingSettings({ tenantId }: BillingSettingsProps) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const { error: toastError } = useToast();
  const { user } = useAuth();
  const [exporting, setExporting] = useState(false);

  const methodLabel = (m: string | null) =>
    m === 'card' ? t('billing.payment_method_card') : m === 'bank_transfer' ? t('billing.payment_method_bank') : m === 'cash' ? t('billing.payment_method_cash') : t('billing.payment_method_pos');

  // P5 (PLATFORM-06, question 7): a receipt, not a tax invoice -- Seen is not VAT-registered.
  const openReceipt = (p: SubscriptionPayment) => {
    const html = subscriptionReceiptHtml(p, {
      shopName: tenant?.name || '',
      locale: localeOf(),
      dir: isRtl ? 'rtl' : 'ltr',
      methodLabel: methodLabel(p.payment_method),
      labels: {
        title: t('billing.receipt.title'), notTaxInvoice: t('billing.receipt.not_tax_invoice'),
        receiptNo: t('billing.receipt.number'), date: t('billing.receipt.date'), shop: t('billing.receipt.shop'),
        plan: t('billing.receipt.plan'), period: t('billing.receipt.period'), method: t('billing.receipt.method'),
        reference: t('billing.receipt.reference'), discount: t('billing.receipt.discount'), total: t('billing.receipt.total'),
        issuer: t('billing.receipt.issuer'),
      },
    });
    if (!printSubscriptionReceipt(html)) toastError(t('billing.receipt.popup_blocked'));
  };

  const [loading, setLoading] = useState(true);
  const [tenant, setTenant] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [currentPlan, setCurrentPlan] = useState<any>(null);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [userRequests, setUserRequests] = useState<SubscriptionRequest[]>([]);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [copiedIban, setCopiedIban] = useState(false);
  const [bankTransfer, setBankTransfer] = useState<BankTransferSettings>(DEFAULT_BANK_TRANSFER_SETTINGS);
  const [showFaq, setShowFaq] = useState(false);

  // Selected plan in upgrade modal
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'card' | 'network' | 'cash'>('bank_transfer');
  const [referenceNo, setReferenceNo] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponPreview, setCouponPreview] = useState<CouponPreview | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchRealBillingData = async () => {
    if (!tenantId || tenantId === 'saas_management') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      // مراجعة-الفريق-التقني-الكامل-2026-10-19.md جلسة brainstorming (توحيد
      // شاشة الفوترة مع جدول plans): كانت هذه الشاشة تعرض مصفوفة باقات
      // ثابتة بالكود (سعر 599/0 مكتوبان حرفياً) منفصلة تماماً عن جدول
      // plans -- تعديل سعر/اسم/ميزات باقة من لوحة السوبر أدمن لم يكن
      // ينعكس هنا إطلاقاً. تُجلَب الآن حية، وتُفلتَر بـis_active (أثر
      // جانبي مفيد: تعطيل باقة من لوحة السوبر أدمن يخفيها عن التجّار فعلياً).
      const [{ data: tenantData }, { data: plansData }, bankTransferData] = await Promise.all([
        supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
        supabase.from('plans').select('*').eq('is_active', true).order('price'),
        getBankTransferSettings(),
      ]);
      setBankTransfer(bankTransferData);

      const activePlans = plansData || [];
      setPlans(activePlans);

      if (tenantData) {
        setTenant(tenantData);
        setCurrentPlan(
          activePlans.find((p) => p.id === tenantData.plan_id) ||
          activePlans.find((p) => p.id === 'free') ||
          null
        );
      }

      // 2. سجل مدفوعات الاشتراك لسِين وحدها -- P5 (PLATFORM-05): كانت هذه
      // القائمة تقرأ public.payments، أي كل مبيعات المحل، وتعرضها كفواتير اشتراك.
      const { data: paymentsData } = await supabase
        .from('saas_subscription_payments')
        .select('id, receipt_number, plan_name, amount, original_amount, discount_amount, payment_method, reference, period_start, period_end, created_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (paymentsData) {
        setPayments(paymentsData as SubscriptionPayment[]);
      }

      // 3. جلب طلبات الاشتراك الخاصة بهذا المشترك (فلترة server-side)
      const myReqs = await fetchMySubscriptionRequests(tenantId);
      setUserRequests(myReqs);
    } catch (err) {
      console.error('فشل جلب بيانات الاشتراك:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRealBillingData();

    const handleReqUpdate = () => {
      fetchRealBillingData();
    };
    window.addEventListener('subscription_request_updated', handleReqUpdate);
    return () => {
      window.removeEventListener('subscription_request_updated', handleReqUpdate);
    };
  }, [tenantId]);

  // A coupon's discount can depend on the selected plan (plan-restricted
  // coupons) -- switching plans invalidates any prior preview, so re-checking
  // is required rather than carrying a stale discounted price forward.
  useEffect(() => {
    setCouponPreview(null);
    setCouponError(null);
  }, [selectedPlanId]);

  useEffect(() => {
    if (!showUpgradeModal) resetCouponState();
  }, [showUpgradeModal]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const copyIbanToClipboard = () => {
    navigator.clipboard.writeText(bankTransfer.iban);
    setCopiedIban(true);
    setTimeout(() => setCopiedIban(false), 2500);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toastError(t('billing.file_too_large'));
        return;
      }
      setProofFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setProofPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const resetCouponState = () => {
    setCouponCode('');
    setCouponPreview(null);
    setCouponError(null);
  };

  const handleCheckCoupon = async () => {
    const targetPlan = plans.find(p => p.id === selectedPlanId) || plans[0];
    if (!targetPlan || !couponCode.trim() || !tenantId) return;
    setCheckingCoupon(true);
    setCouponError(null);
    setCouponPreview(null);
    try {
      const preview = await previewCoupon(couponCode.trim(), tenantId, targetPlan.id);
      setCouponPreview(preview);
    } catch (err: any) {
      setCouponError(getFriendlyErrorMessage(err));
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleSubmitSubscriptionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return;

    const targetPlan = plans.find(p => p.id === selectedPlanId) || plans[0];
    if (!targetPlan) return;

    if (targetPlan.price > 0 && !proofPreview && !referenceNo.trim()) {
      toastError(t('billing.proof_required_alert'));
      return;
    }

    setSubmitting(true);

    try {
      const result = await createSubscriptionRequest({
        tenant_id: tenantId,
        tenant_name: tenant?.name || 'سين',
        tenant_email: tenant?.owner_email || '',
        plan_id: targetPlan.id,
        payment_method: paymentMethod,
        proof_url: proofPreview || null,
        reference_no: referenceNo.trim() || null,
        notes: notes.trim() || null,
        coupon_code: couponCode.trim() || null,
      });

      showToast(
        result.discount_amount > 0
          ? t('billing.request_sent_success_discounted', {
              original: formatCurrency(result.original_amount),
              discount: formatCurrency(result.discount_amount),
              amount: formatCurrency(result.amount),
            })
          : t('billing.request_sent_success')
      );
      setShowUpgradeModal(false);
      setProofFile(null);
      setProofPreview(null);
      setReferenceNo('');
      setNotes('');
      resetCouponState();
      await fetchRealBillingData();
    } catch (err: any) {
      toastError(explainOr(err, t('billing.request_submit_error')));
    } finally {
      setSubmitting(false);
    }
  };

  // The cheapest paid plan, when a button opens the upgrade window with no
  // card picked first (e.g. the generic "send payment proof" buttons below).
  const getDefaultUpgradePlanId = () => plans.find((p) => p.price > 0)?.id || plans[0]?.id || '';

  const getPlanDisplayName = () => (isTrialPlanId(tenant?.plan_id) ? t('billing.plans.free.name_trial') : planNameText(currentPlan?.name, t)) || t('billing.plans.free.name_trial');

  const getPlanStatusLabel = () => {
    const status = (tenant?.status || 'active') === 'active' && isTrialPlanId(tenant?.plan_id) ? 'trial' : (tenant?.status || 'active'); // T4: the free plan is the trial
    switch (status) {
      case 'active':
        return { label: t('billing.status.active'), bg: 'bg-[var(--seen-success-bg)] text-success border-success/20' };
      case 'trial':
      case 'onboarding':
        return { label: t('billing.status.trial'), bg: 'bg-[var(--seen-warning-bg)] text-warning border-warning/20' };
      case 'suspended':
      case 'locked':
        return { label: t('billing.status.suspended'), bg: 'bg-[var(--seen-danger-bg)] text-danger border-danger/20' };
      default:
        return { label: t('billing.status.active'), bg: 'bg-brand/10 text-brand border-brand/20' };
    }
  };

  const getNextBillingDate = () => {
    const locale = localeOf();
    if (tenant?.subscription_end_date) {
      return new Date(tenant.subscription_end_date).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
    }
    if (tenant?.trial_ends_at) {
      return new Date(tenant.trial_ends_at).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
    }
    if (tenant?.created_at) {
      const created = new Date(tenant.created_at);
      created.setFullYear(created.getFullYear() + 1);
      return created.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
    }
    return new Date(Date.now() + 365 * 86400000).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const statusBadge = getPlanStatusLabel();
  const pendingRequests = userRequests.filter(r => r.status === 'pending');

  if (loading) {
    return (
      <div className="bg-surface p-12 rounded-3xl border border-border flex flex-col items-center justify-center space-y-4">
        <RefreshCw size={32} className="text-brand animate-spin" />
        <p className="text-sm font-bold text-content-muted">{t('billing.loading_text')}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-8 max-w-6xl mx-auto w-full relative", isRtl ? "text-right" : "text-left")} dir={isRtl ? "rtl" : "ltr"}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] bg-surface-muted text-white px-5 sm:px-6 py-3.5 rounded-2xl shadow-2xl text-sm font-black flex items-center gap-3 border border-brand/30 animate-bounce">
          <Sparkles size={18} className="text-warning shrink-0" />
          <span className="text-center">{toastMessage}</span>
        </div>
      )}

      {/* Pending Request Alert Banner */}
      {pendingRequests.length > 0 && (
        <div className="bg-[var(--seen-warning-bg)] border-2 border-warning/30 p-5 rounded-3xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-warning shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-[var(--seen-warning-bg)] text-warning rounded-2xl shrink-0">
              <Clock size={24} className="animate-spin" />
            </div>
            <div>
              <h4 className="font-black text-sm sm:text-base">{t('billing.pending_request_title')}</h4>
              <p className="text-sm text-content-muted font-bold mt-0.5">
                {t('billing.pending_request_desc', {
                  planName: pendingRequests[0].plan_name,
                  date: dateText(pendingRequests[0].created_at)
                })}
              </p>
              {pendingRequests[0].discount_amount ? (
                <p className="text-sm font-black text-warning mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 dir-ltr justify-start">
                  <span className="text-content-muted font-bold text-sm line-through">
                    <PriceDisplay amount={pendingRequests[0].original_amount ?? pendingRequests[0].amount + pendingRequests[0].discount_amount} />
                  </span>
                  <span className="text-danger font-bold text-sm">-<PriceDisplay amount={pendingRequests[0].discount_amount} /></span>
                  <span>→ <PriceDisplay amount={pendingRequests[0].amount} /></span>
                  {pendingRequests[0].coupon_code && (
                    <span className="text-content-muted font-bold text-sm not-italic">({pendingRequests[0].coupon_code})</span>
                  )}
                </p>
              ) : (
                <p className="text-sm font-black text-warning mt-1 dir-ltr flex justify-start">
                  <PriceDisplay amount={pendingRequests[0].amount} />
                </p>
              )}
            </div>
          </div>
          <span className="px-4 py-1.5 bg-[var(--seen-warning-bg)] border border-warning/40 rounded-full text-sm font-black text-warning shrink-0">
            {t('billing.pending_request_status')}
          </span>
        </div>
      )}

      {/* Hero Active Plan Overview Banner */}
      <div className="bg-surface border-2 border-brand/20 p-6 sm:p-10 rounded-2xl shadow-xl shadow-brand/5 relative overflow-hidden transition-all">
        <div className="absolute top-0 right-0 w-96 h-96 bg-brand/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-brand/5 rounded-full blur-2xl pointer-events-none -ml-20 -mb-20" />

        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-8">
          <div className="space-y-4 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 bg-brand/10 border border-brand/20 px-3.5 py-1 rounded-full text-sm font-black text-brand">
                <Zap size={14} className="fill-brand" />
                <span>{t('billing.current_plan_badge')}</span>
              </span>
              <span className={`px-3 py-1 rounded-full text-sm font-black border ${statusBadge.bg}`}>
                {statusBadge.label}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-content">
                {getPlanDisplayName()}
              </h2>
              <span className="text-brand text-2xl sm:text-3xl font-black font-mono dir-ltr">
                {currentPlan && currentPlan.price > 0 ? <PriceDisplay amount={currentPlan.price} /> : t('billing.price_free')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm font-bold text-content-muted pt-3 border-t border-border/60">
              <span className="flex items-center gap-1.5 text-content font-bold">
                <ShieldCheck size={16} className="text-success" />
                {t('billing.store_id')} <span className="font-mono text-brand font-black">{tenantId.slice(0, 8).toUpperCase()}</span>
              </span>
              <span>•</span>
              <span>{t('billing.next_billing_date')} <span className="text-content font-black">{getNextBillingDate()}</span></span>
            </div>
          </div>

          {/* min-width only from sm: at 320-360px a hard 280px floor overflowed. */}
          <div className="bg-surface-muted/90 backdrop-blur-md p-5 sm:p-8 rounded-2xl border border-border text-center sm:min-w-[280px] w-full lg:w-auto shrink-0 flex flex-col justify-between shadow-sm space-y-4">
            <div>
              <p className="text-content-muted font-black uppercase text-sm mb-1">{t('billing.billing_status_title')}</p>
              <p className="text-2xl sm:text-3xl font-black text-content">{getNextBillingDate()}</p>
              {currentPlan?.price > 0 && <p className="text-sm text-success font-bold mt-1">✓ {t('billing.vat_included_hint')}</p>}
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedPlanId(getDefaultUpgradePlanId());
                setShowUpgradeModal(true);
              }}
              className="w-full bg-brand hover:bg-brand/90 text-white px-6 py-4 rounded-2xl font-black transition-all hover:scale-[1.02] active:scale-95 shadow-lg shadow-brand/20 flex items-center justify-center gap-2 cursor-pointer text-sm"
            >
              <Sparkles size={18} />
              <span>{t('billing.upgrade_btn_action')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* World-Class Comparative Pricing Section (الباقات المتاحة) */}
      <div className="space-y-6">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <span className="text-sm font-black text-brand bg-brand/10 px-4 py-1.5 rounded-full border border-brand/20 uppercase inline-block">
            {t('billing.pricing_eyebrow')}
          </span>
          <h3 className="text-2xl sm:text-3xl font-black text-content">{t('billing.pricing_title')}</h3>
          <p className="text-sm text-content-muted font-bold">
            {t('billing.pricing_desc')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const isCurrent = tenant?.plan_id === plan.id || (!tenant?.plan_id && plan.id === 'free');
            return (
              <div
                key={plan.id}
                className="rounded-2xl p-6 sm:p-8 flex flex-col justify-between relative transition-all duration-300 border-2 bg-surface border-border hover:border-brand/40 shadow-sm"
              >
                <div className="space-y-6">
                  {/* Plan Name & Price Header */}
                  <div className="border-b border-border pb-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xl sm:text-2xl font-black text-content">{planNameText(plan.name, t)}</h4>
                      {isCurrent && (
                        <span className="px-3 py-1 bg-[var(--seen-success-bg)] text-success border border-success/20 rounded-full text-sm font-black">
                          {t('billing.card_current_plan')}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-2 pt-2">
                      <span className="text-3xl sm:text-4xl font-black text-content font-mono dir-ltr">
                        {plan.price > 0 ? <PriceDisplay amount={plan.price} /> : t('billing.price_free')}
                      </span>
                    </div>
                  </div>

                  {/* Plan Features Checklist */}
                  <div className="space-y-3">
                    <p className="text-sm font-black text-content uppercase">{t('billing.card_included_features')}</p>
                    <ul className="space-y-2.5">
                      {(plan.features || []).map((feat: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm font-bold text-content leading-relaxed">
                          <CheckCircle2 size={16} className="text-success shrink-0 mt-0.5" />
                          <span>{planFeatureText(feat, t)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Card Action CTA */}
                <div className="pt-8">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(plan.id);
                      setShowUpgradeModal(true);
                    }}
                    className="w-full py-4 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md bg-surface-muted hover:bg-border text-content hover:scale-[1.02]"
                  >
                    <Sparkles size={16} />
                    <span>{isCurrent ? t('billing.card_renew_or_confirm') : t('billing.card_switch_to', { planName: planNameText(plan.name, t) })}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Real Invoices & Payments History */}
      <div className="bg-surface p-6 sm:p-8 rounded-2xl border border-border shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between pb-4 border-b border-border gap-4">
          <div>
            <h4 className="text-lg sm:text-xl font-black text-content flex items-center gap-2.5">
              <CreditCard size={22} className="text-brand" />
              <span>{t('billing.history_title')}</span>
            </h4>
            <p className="text-sm text-content-muted font-bold mt-1">
              {t('billing.history_subtitle')}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={fetchRealBillingData}
              className="p-2.5 bg-surface-muted hover:bg-border rounded-xl text-content-muted hover:text-content transition-all cursor-pointer"
              title={t('billing.history_refresh_tip')}
            >
              <RefreshCw size={16} />
            </button>

            <button
              type="button"
              onClick={() => { setSelectedPlanId(getDefaultUpgradePlanId()); setShowUpgradeModal(true); }}
              className="text-sm font-black text-white bg-brand hover:bg-brand/90 px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 w-full sm:w-auto justify-center shadow-md shadow-brand/20 cursor-pointer"
            >
              <Plus size={16} />
              <span>{t('billing.history_send_proof')}</span>
            </button>
          </div>
        </div>

        {payments.length > 0 ? (
          <div className="space-y-3 w-full">
            {payments.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center p-4 sm:p-5 bg-surface-muted/40 hover:bg-surface border-2 border-transparent hover:border-brand/20 rounded-2xl transition-all group gap-4"
              >
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-right">
                  <div className="w-12 h-12 bg-[var(--seen-success-bg)] text-success rounded-2xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <p className="font-black text-content text-sm sm:text-base">
                      {inv.plan_name || t('billing.history_notes_fallback')}
                    </p>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-sm text-content-muted font-bold mt-1">
                      <span>{new Date(inv.created_at).toLocaleDateString(localeOf(), { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                      <span>•</span>
                      <span className="font-mono dir-ltr">
                        {inv.receipt_number}
                      </span>
                      <span>•</span>
                      <span className="bg-brand/10 text-brand px-2 py-0.5 rounded-md text-sm font-black">
                        {methodLabel(inv.payment_method)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-start gap-6">
                  <span className="text-xl font-black text-content">
                    <PriceDisplay amount={Number(inv.amount)} />
                  </span>
                  <div className="p-2 bg-[var(--seen-success-bg)] text-success rounded-xl text-sm font-black flex items-center gap-1">
                    <span>{t('billing.status_completed')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openReceipt(inv)}
                    className="p-2 rounded-xl text-sm font-black flex items-center gap-1 border-2 border-border hover:border-brand/40 text-content cursor-pointer"
                  >
                    <Download size={14} />
                    <span>{t('billing.receipt_button')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 sm:p-12 text-center bg-surface-muted/30 rounded-2xl border-2 border-dashed border-border space-y-4">
            <div className="w-16 h-16 bg-surface-muted text-content-muted rounded-full flex items-center justify-center mx-auto">
              <AlertCircle size={28} />
            </div>
            <div className="space-y-1">
              <p className="text-base font-black text-content">{t('billing.history_empty_title')}</p>
              <p className="text-sm text-content-muted font-bold max-w-md mx-auto leading-relaxed">
                {t('billing.history_empty_desc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => { setSelectedPlanId(getDefaultUpgradePlanId()); setShowUpgradeModal(true); }}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-brand text-white rounded-xl text-sm font-black hover:bg-brand/90 transition-all cursor-pointer shadow-md shadow-brand/20"
            >
              <Plus size={16} />
              <span>{t('billing.history_empty_btn')}</span>
            </button>
          </div>
        )}
      </div>

      {/* P5 (PLATFORM-08): the owner's own data -- export it, or ask for it to be deleted. */}
      {tenant?.owner_uid && user?.id === tenant.owner_uid && (
        <section className="bg-surface rounded-3xl border border-border p-5 sm:p-6 space-y-3" aria-labelledby="billing-data-heading">
          <h3 id="billing-data-heading" className="text-base font-black text-content">{t('billing.data.title')}</h3>
          <p className="text-sm text-content-muted font-bold leading-relaxed">{t('billing.data.desc')}</p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={exporting}
              onClick={async () => {
                setExporting(true);
                try { await exportTenantData(tenantId, tenant?.name); }
                catch (err) { toastError(getFriendlyErrorMessage(err)); }
                finally { setExporting(false); }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-border text-sm font-black text-content hover:border-brand/40 disabled:opacity-50 cursor-pointer"
            >
              <Download size={16} />
              {exporting ? t('billing.data.exporting') : t('billing.data.export')}
            </button>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('billing.data.delete_subject'))}&body=${encodeURIComponent(`${tenant?.name || ''} (${tenantId})`)}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-danger/30 text-sm font-black text-danger hover:bg-danger/5"
            >
              {t('billing.data.request_delete')}
            </a>
          </div>
        </section>
      )}

      {/* Upgrade / Renewal Modal (إرفاق إثبات الدفع) */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 sm:p-8 max-w-xl w-full border border-border shadow-2xl space-y-6 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h4 className="text-xl font-black text-content flex items-center gap-2">
                <Sparkles size={22} className="text-warning" />
                <span>{t('billing.modal_title')}</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="p-1 text-content-muted hover:text-content hover:bg-surface-muted rounded-full transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitSubscriptionRequest} className="space-y-5">
              {/* Plan Selection */}
              <div className="space-y-2">
                <label className="text-sm font-black text-content uppercase block">
                  {t('billing.modal_choose_plan')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPlanId(p.id)}
                      className={`p-4 rounded-2xl border-2 cursor-pointer transition-all space-y-2 relative overflow-hidden ${
                        selectedPlanId === p.id
                          ? 'border-brand bg-brand/5 shadow-md ring-2 ring-brand/20'
                          : 'border-border hover:border-brand/40 bg-surface'
                      }`}
                    >
                      {selectedPlanId === p.id && (
                        <div className="absolute top-2 left-2 text-brand">
                          <CheckCircle2 size={18} />
                        </div>
                      )}
                      <div className="flex items-center justify-between pl-5">
                        <span className="font-black text-content text-sm">{planNameText(p.name, t)}</span>
                        <span className="text-sm font-black text-brand dir-ltr font-mono">
                          {p.price > 0 ? <PriceDisplay amount={p.price} /> : t('billing.price_free')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-2">
                <label className="text-sm font-black text-content uppercase block">{t('billing.modal_payment_method')}</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'bank_transfer', label: t('billing.modal_method_bank') },
                    { id: 'card', label: t('billing.modal_method_card') },
                    { id: 'network', label: t('billing.modal_method_pos') },
                    { id: 'cash', label: t('billing.modal_method_cash') },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as any)}
                      className={`p-3 rounded-xl border text-sm font-black transition-all cursor-pointer ${
                        paymentMethod === m.id
                          ? 'border-brand bg-brand/10 text-brand shadow-sm'
                          : 'border-border text-content-muted bg-surface hover:bg-surface-muted'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bank Transfer Details Box */}
              {paymentMethod === 'bank_transfer' && (
                <div className="p-4 bg-surface-muted rounded-2xl border border-border space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-black text-content flex items-center gap-1.5">
                      <Building2 size={16} className="text-brand" />
                      <span>{t('billing.modal_bank_approved')}</span>
                    </p>
                    <button
                      type="button"
                      onClick={copyIbanToClipboard}
                      className="px-3 py-1 bg-brand/10 hover:bg-brand/20 text-brand rounded-lg text-sm font-black flex items-center gap-1 transition-all cursor-pointer"
                    >
                      {copiedIban ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedIban ? t('billing.modal_iban_copied') : t('billing.modal_copy_iban')}</span>
                    </button>
                  </div>

                  <div className="space-y-1 text-content-muted font-bold text-sm">
                    <p>{t('billing.modal_bank_name_label')} <span className="text-content font-mono font-bold">{bankTransfer.bankName}</span></p>
                    <p>{t('billing.modal_bank_holder_label')} <span className="text-content font-bold">{bankTransfer.accountHolder}</span></p>
                    <p>{t('billing.modal_iban_label')} <span className="text-brand font-mono dir-ltr select-all font-black">{bankTransfer.iban}</span></p>
                  </div>
                </div>
              )}

              {/* Attach Proof File (إرفاق إثبات الدفع) */}
              <div className="space-y-2">
                <label className="text-sm font-black text-content uppercase block flex items-center justify-between">
                  <span>{t('billing.modal_proof_label')} <span className="text-danger">{t('billing.modal_proof_req')}</span></span>
                  <span className="text-sm text-content-muted font-bold">{t('billing.modal_proof_hint')}</span>
                </label>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {!proofPreview ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full p-6 border-2 border-dashed border-brand/40 hover:border-brand bg-brand/5 rounded-2xl flex flex-col items-center justify-center space-y-2 transition-all cursor-pointer group"
                  >
                    <div className="w-12 h-12 bg-brand/10 text-brand rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Upload size={24} />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-black text-content">{t('billing.modal_proof_btn')}</p>
                      <p className="text-sm text-content-muted font-bold mt-1">{t('billing.modal_proof_formats')}</p>
                    </div>
                  </button>
                ) : (
                  <div className="relative p-4 bg-surface-muted border-2 border-brand/30 rounded-2xl flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-12 h-12 rounded-xl border border-border overflow-hidden shrink-0 bg-surface flex items-center justify-center">
                        {proofFile?.type.includes('image') ? (
                          <img src={proofPreview} alt="Proof" className="w-full h-full object-cover" />
                        ) : (
                          <FileImage size={24} className="text-brand" />
                        )}
                      </div>
                      <div className="truncate">
                        <p className="text-sm font-black text-content truncate">{proofFile?.name || t('billing.modal_proof_fallback_filename')}</p>
                        <p className="text-sm text-success font-bold mt-0.5">{t('billing.modal_proof_success')}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProofFile(null);
                        setProofPreview(null);
                      }}
                      className="p-2 bg-[var(--seen-danger-bg)] text-danger hover:bg-danger/20 rounded-xl transition-all cursor-pointer shrink-0"
                      title={t('billing.modal_proof_delete')}
                    >
                      <X size={18} />
                    </button>
                  </div>
                )}
              </div>

              {/* Reference No */}
              <div className="space-y-1.5">
                <label className="text-sm font-black text-content uppercase block">
                  {t('billing.modal_ref_label')}
                </label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder={t('billing.modal_ref_placeholder')}
                  className="w-full p-3.5 bg-surface-muted border border-border rounded-xl text-sm font-bold text-content focus:border-brand focus:outline-none"
                />
              </div>

              {/* Coupon Code (كود الخصم) */}
              <div className="space-y-1.5">
                <label className="text-sm font-black text-content uppercase block">
                  {t('billing.modal_coupon_label', 'كود الخصم (اختياري)')}
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Tag size={16} className="absolute top-1/2 -translate-y-1/2 start-3.5 text-content-muted" />
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) => { setCouponCode(e.target.value); setCouponPreview(null); setCouponError(null); }}
                      onKeyDown={(e) => {
                        // Enter inside this field used to submit the whole
                        // upgrade form silently (the coupon discount still
                        // applied server-side, but with no visible preview
                        // -- reported as "the coupon works but the
                        // discounted price never shows"). Run the check
                        // instead, like clicking the button next to it.
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCheckCoupon();
                        }
                      }}
                      placeholder={t('billing.modal_coupon_placeholder', 'مثال: OFF-AB12X7')}
                      className="w-full p-3.5 ps-10 bg-surface-muted border border-border rounded-xl text-sm font-bold text-content focus:border-brand focus:outline-none dir-ltr text-left"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCheckCoupon}
                    disabled={!couponCode.trim() || checkingCoupon}
                    className="px-4 py-3.5 bg-surface-muted hover:bg-border text-content font-black rounded-xl text-sm transition-all cursor-pointer disabled:opacity-50 shrink-0 flex items-center gap-1.5"
                  >
                    {checkingCoupon ? <RefreshCw size={14} className="animate-spin" /> : t('billing.modal_coupon_check', 'تحقق')}
                  </button>
                </div>
                {couponError && (
                  <p className="text-sm text-danger font-bold">{couponError}</p>
                )}
                {couponPreview && (
                  <div className="p-3.5 bg-[var(--seen-success-bg)] border border-success/20 rounded-xl text-sm font-bold text-success space-y-1.5">
                    <p className="font-black">{t('billing.modal_coupon_applied', 'تم تطبيق الخصم 🎉')}</p>
                    <div className="flex items-center justify-between text-content-muted">
                      <span>{t('billing.modal_coupon_price_before', 'السعر قبل الخصم')}</span>
                      <span className="dir-ltr line-through">
                        <PriceDisplay amount={couponPreview.discount_amount + couponPreview.final_amount} />
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-danger">
                      <span>{t('billing.modal_coupon_discount_label', 'الخصم')}</span>
                      <span className="dir-ltr">-<PriceDisplay amount={couponPreview.discount_amount} /></span>
                    </div>
                    <div className="flex items-center justify-between font-black text-sm pt-1.5 border-t border-success/20">
                      <span>{t('billing.modal_coupon_price_after', 'السعر بعد الخصم')}</span>
                      <span className="dir-ltr"><PriceDisplay amount={couponPreview.final_amount} /></span>
                    </div>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-sm font-black text-content uppercase block">
                  {t('billing.modal_notes_label')}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('billing.modal_notes_placeholder')}
                  className="w-full p-3.5 bg-surface-muted border border-border rounded-xl text-sm font-bold text-content focus:border-brand focus:outline-none resize-none"
                />
              </div>

              <div className="p-4 bg-brand/10 border border-brand/20 rounded-2xl text-sm font-bold text-brand leading-relaxed">
                {t('billing.modal_submit_tip')}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(false)}
                  className="flex-1 py-3.5 bg-surface-muted hover:bg-border text-content font-bold rounded-xl text-sm transition-all cursor-pointer"
                >
                  {t('billing.modal_cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3.5 bg-brand hover:bg-brand/90 disabled:opacity-50 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-brand/20 transition-all cursor-pointer"
                >
                  {submitting ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      <span>{t('billing.modal_submit')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
