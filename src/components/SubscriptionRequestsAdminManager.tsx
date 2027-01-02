import React, { useState, useEffect } from 'react';
import { CreditCard, Clock, CheckCircle2, XCircle, FileText, Eye, Download, RefreshCw, Search, Filter, Building2, Mail, ShieldCheck, X, AlertCircle, Tag } from 'lucide-react';
import { Icon } from './ui/Icon';
import { PriceDisplay } from './PriceDisplay';
import { IconInput } from './ui/IconInput';
import { 
  fetchSubscriptionRequests, 
  approveSubscriptionRequest, 
  rejectSubscriptionRequest, 
  SubscriptionRequest 
} from '../services/subscriptionRequestService';
import { useDirection } from '../lib/direction';
import { useConfirm } from '../contexts/ConfirmContext';
import { explainOr } from '../lib/userFacingError';
import { onlinePaymentNear } from '../services/billingService';

export default function SubscriptionRequestsAdminManager() {
  const { t, locale } = useDirection();
  const { confirm } = useConfirm();
  const [requests, setRequests] = useState<SubscriptionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Modal for viewing proof of payment image
  const [selectedProofUrl, setSelectedProofUrl] = useState<string | null>(null);
  
  // Action state
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingReq, setRejectingReq] = useState<SubscriptionRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadRequests = async () => {
    setLoading(true);
    try {
      const data = await fetchSubscriptionRequests();
      setRequests(data);
    } catch (e) {
      console.error('Failed to load subscription requests:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
    const handleUpdate = () => loadRequests();
    window.addEventListener('subscription_request_updated', handleUpdate);
    return () => window.removeEventListener('subscription_request_updated', handleUpdate);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleApprove = async (req: SubscriptionRequest) => {
    const ask = t('subscription.requests.approve_confirm', { plan: req.plan_name, tenant: req.tenant_name || req.tenant_id });
    // Paid online as well: approving the transfer would add a second year (seen-moyasar-payments-task.md, question 2).
    let paidOnline = '';
    try {
      const near = await onlinePaymentNear(req.tenant_id, req.created_at);
      if (near) paidOnline = `${t('saas.payments.paid_online_warning', { amount: near.amount_halalas / 100, date: new Date(near.paid_at).toLocaleDateString(locale) })}\n\n`;
    } catch { paidOnline = `${t('saas.payments.paid_online_unknown')}\n\n`; }
    if (!(await confirm(paidOnline + ask))) {
      return;
    }
    setProcessingId(req.id);
    try {
      await approveSubscriptionRequest(req.id);
      showToast(t('subscription.requests.approve_success', { plan: req.plan_name }));
      await loadRequests();
    } catch (err: any) {
      showToast(explainOr(err, t('subscription.requests.approve_error')));
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectingReq) return;
    setProcessingId(rejectingReq.id);
    try {
      await rejectSubscriptionRequest(rejectingReq.id, rejectionReason.trim() || t('subscription.requests.default_rejection_reason'));
      showToast(t('subscription.requests.reject_success'));
      setRejectingReq(null);
      setRejectionReason('');
      await loadRequests();
    } catch (err: any) {
      showToast(explainOr(err, t('subscription.requests.reject_error')));
    } finally {
      setProcessingId(null);
    }
  };

  const filteredRequests = requests.filter(req => {
    const matchesStatus = filterStatus === 'all' || req.status === filterStatus;
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch = !query || 
      (req.tenant_name && req.tenant_name.toLowerCase().includes(query)) ||
      (req.tenant_email && req.tenant_email.toLowerCase().includes(query)) ||
      (req.reference_no && req.reference_no.toLowerCase().includes(query)) ||
      (req.plan_name && req.plan_name.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });

  const pendingCount = requests.filter(r => r.status === 'pending').length;
  const approvedCount = requests.filter(r => r.status === 'approved').length;
  const rejectedCount = requests.filter(r => r.status === 'rejected').length;

  return (
    <div className="space-y-6 w-full">
      <header><h2 className="text-3xl font-black text-content">{t('saas.menu_subscriptions')}</h2>
        <p className="text-content-muted font-bold text-sm mt-1">{t('saas.console.requests_subtitle')}</p></header>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl text-sm font-black flex items-center gap-3 border border-brand/30 animate-bounce">
          <Icon name="credit-card" size={18} className="text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}
      <div className="grid grid-cols-1 main-640:grid-cols-3 gap-4">
        <div className="bg-surface p-6 rounded-3xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-black text-content-muted uppercase mb-1">{t('subscription.requests.pending_count_label')}</p>
            <p className="text-3xl font-black text-warning">{pendingCount}</p>
          </div>
          <div className="p-4 bg-[var(--seen-warning-bg)] text-warning rounded-2xl">
            <Clock size={28} />
          </div>
        </div>

        <div className="bg-surface p-6 rounded-3xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-black text-content-muted uppercase mb-1">{t('subscription.requests.approved_count_label')}</p>
            <p className="text-3xl font-black text-success">{approvedCount}</p>
          </div>
          <div className="p-4 bg-[var(--seen-success-bg)] text-success rounded-2xl">
            <CheckCircle2 size={28} />
          </div>
        </div>

        <div className="bg-surface p-6 rounded-3xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-black text-content-muted uppercase mb-1">{t('subscription.requests.rejected_count_label')}</p>
            <p className="text-3xl font-black text-danger">{rejectedCount}</p>
          </div>
          <div className="p-4 bg-[var(--seen-danger-bg)] text-danger rounded-2xl">
            <XCircle size={28} />
          </div>
        </div>
      </div>

      {/* Control Bar: Search & Status Filters */}
      <div className="bg-surface p-4 main-640:p-6 rounded-3xl border border-border shadow-sm flex flex-col main-720:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 w-full main-720:w-auto">
          <button
            onClick={() => setFilterStatus('pending')}
            className={`px-5 py-2.5 rounded-2xl text-sm font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
              filterStatus === 'pending'
                ? 'bg-warning text-white shadow-lg shadow-warning/20'
                : 'bg-surface-muted text-content-muted hover:text-content'
            }`}
          >
            <Clock size={16} />
            <span>{t('inventory.status_pending')}</span>
            {pendingCount > 0 && (
              <span className="bg-white/20 text-white px-2 py-0.5 rounded-full text-sm font-black">
                {pendingCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setFilterStatus('all')}
            className={`px-5 py-2.5 rounded-2xl text-sm font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
              filterStatus === 'all'
                ? 'bg-brand text-white shadow-lg shadow-brand/20'
                : 'bg-surface-muted text-content-muted hover:text-content'
            }`}
          >
            <span>{t('dashboard.all_orders')} ({requests.length})</span>
          </button>

          <button
            onClick={() => setFilterStatus('approved')}
            className={`px-5 py-2.5 rounded-2xl text-sm font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
              filterStatus === 'approved'
                ? 'bg-success text-white shadow-lg shadow-success/20'
                : 'bg-surface-muted text-content-muted hover:text-content'
            }`}
          >
            <CheckCircle2 size={16} />
            <span>{t('subscription.requests.filter_approved')} ({approvedCount})</span>
          </button>

          <button
            onClick={() => setFilterStatus('rejected')}
            className={`px-5 py-2.5 rounded-2xl text-sm font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
              filterStatus === 'rejected'
                ? 'bg-danger text-white shadow-lg shadow-danger/20'
                : 'bg-surface-muted text-content-muted hover:text-content'
            }`}
          >
            <XCircle size={16} />
            <span>{t('subscription.requests.filter_rejected')} ({rejectedCount})</span>
          </button>
        </div>

        <div className="flex items-center gap-3 w-full main-720:w-auto">
          <IconInput
            type="text"
            startIcon={Search}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('subscription.requests.search_placeholder')}
            containerClassName="flex-1 main-720:w-64"
          />

          <button
            onClick={loadRequests}
            className="p-2.5 bg-surface-muted hover:bg-border rounded-2xl text-content-muted hover:text-content transition-all cursor-pointer"
            title={t('subscription.requests.refresh_list')}
            aria-label={t('subscription.requests.refresh_list')}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Requests List */}
      <div className="bg-surface rounded-3xl border border-border shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-content-muted flex flex-col items-center gap-3">
            <RefreshCw size={28} className="animate-spin text-brand" />
            <p className="text-sm font-bold">{t('subscription.requests.loading')}</p>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-12 text-center text-content-muted space-y-3">
            <div className="w-16 h-16 bg-surface-muted rounded-full flex items-center justify-center mx-auto text-content-muted">
              <FileText size={28} />
            </div>
            <p className="text-base font-black text-content">{t('subscription.requests.empty_title')}</p>
            <p className="text-sm font-bold max-w-sm mx-auto">
              {t('subscription.requests.empty_desc')}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredRequests.map((req) => (
              <div key={req.id} className="p-6 hover:bg-surface-muted/40 transition-all flex flex-col main-900:flex-row items-start main-900:items-center justify-between gap-6">
                {/* Left side info */}
                <div className="space-y-3 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-lg font-black text-content flex items-center gap-2">
                      <Building2 size={18} className="text-brand" />
                      {req.tenant_name || t('saas.default_subscriber_name')}
                    </span>

                    {/* Status Badge */}
                    {req.status === 'pending' && (
                      <span className="px-3 py-1 bg-[var(--seen-warning-bg)] text-warning border border-warning/20 rounded-full text-sm font-black flex items-center gap-1.5 animate-pulse">
                        <Clock size={12} />
                        {t('subscription.requests.status_pending')}
                      </span>
                    )}
                    {req.status === 'approved' && (
                      <span className="px-3 py-1 bg-[var(--seen-success-bg)] text-success border border-success/20 rounded-full text-sm font-black flex items-center gap-1.5">
                        <CheckCircle2 size={12} />
                        {t('subscription.requests.status_approved_active')}
                      </span>
                    )}
                    {req.status === 'rejected' && (
                      <span className="px-3 py-1 bg-[var(--seen-danger-bg)] text-danger border border-danger/20 rounded-full text-sm font-black flex items-center gap-1.5">
                        <XCircle size={12} />
                        {t('subscription.requests.status_rejected')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 main-640:grid-cols-3 gap-2 text-sm font-bold text-content-muted">
                    <div className="flex items-center gap-1.5">
                      <Mail size={14} className="text-content-muted" />
                      <span>{t('subscription.requests.email')}: <span className="text-content">{req.tenant_email || t('common.not_available')}</span></span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <CreditCard size={14} className="text-content-muted" />
                      <span>{t('common.method')}: <span className="text-brand font-black">{req.payment_method === 'bank_transfer' ? t('billing.modal_method_bank') : req.payment_method === 'card' ? t('billing.payment_method_card') : t('subscription.requests.method_cash_direct')}</span></span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Clock size={14} className="text-content-muted" />
                      <span>{t('common.date')}: <span className="text-content">{new Date(req.created_at).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-sm font-bold bg-surface-muted/60 p-3 rounded-2xl border border-border/60">
                    <div>
                      <span>{t('subscription.requests.requested_plan')}: </span>
                      <span className="text-content font-black">{req.plan_name}</span>
                    </div>
                    <span>•</span>
                    <div>
                      <span>{t('common.amount')}: </span>
                      {req.discount_amount ? (
                        <span className="inline-flex items-center gap-2 dir-ltr">
                          <span className="text-content-muted font-bold text-sm line-through">
                            <PriceDisplay amount={req.original_amount ?? req.amount + req.discount_amount} />
                          </span>
                          <span className="text-danger font-black text-sm">-<PriceDisplay amount={req.discount_amount} /></span>
                          <span className="text-success font-black">→ <PriceDisplay amount={req.amount} /></span>
                        </span>
                      ) : (
                        <span className="text-success font-black dir-ltr inline-block">
                          <PriceDisplay amount={req.amount} />
                        </span>
                      )}
                    </div>
                    {req.coupon_code && (
                      <>
                        <span>•</span>
                        <div className="flex items-center gap-1.5">
                          <Tag size={13} className="text-brand" />
                          <span className="text-brand font-mono font-black">{req.coupon_code}</span>
                        </div>
                      </>
                    )}
                    {req.reference_no && (
                      <>
                        <span>•</span>
                        <div>
                          <span>{t('subscription.requests.reference_no')}: </span>
                          <span className="text-brand font-mono">{req.reference_no}</span>
                        </div>
                      </>
                    )}
                    {req.notes && (
                      <>
                        <span>•</span>
                        <div className="text-content-muted truncate max-w-xs">
                          <span>{t('subscription.requests.note')}: </span>
                          <span>"{req.notes}"</span>
                        </div>
                      </>
                    )}
                  </div>

                  {req.rejection_reason && (
                    <p className="text-sm font-bold text-danger bg-[var(--seen-danger-bg)] p-2.5 rounded-xl border border-danger/20">
                      {t('subscription.requests.rejection_reason_value', { reason: req.rejection_reason })}
                    </p>
                  )}
                </div>

                {/* Right side actions & proof button */}
                <div className="flex flex-wrap main-640:flex-nowrap items-center gap-3 w-full main-900:w-auto shrink-0 justify-end">
                  {/* Proof of Payment Button */}
                  {req.proof_url ? (
                    <button
                      type="button"
                      onClick={() => setSelectedProofUrl(req.proof_url!)}
                      className="px-4 py-2.5 bg-brand/10 hover:bg-brand/20 text-brand border border-brand/20 rounded-2xl text-sm font-black flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <Eye size={16} />
                      <span>{t('subscription.requests.view_proof')}</span>
                    </button>
                  ) : (
                    <span className="px-3 py-2 bg-surface-muted text-content-muted rounded-xl text-sm font-bold border border-border">
                      {t('subscription.requests.no_attachment')}
                    </span>
                  )}

                  {/* Approve / Reject Actions if pending */}
                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={processingId === req.id}
                        onClick={() => handleApprove(req)}
                        className="px-5 py-2.5 bg-success hover:bg-success/90 text-white rounded-2xl text-sm font-black shadow-lg shadow-success/20 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                      >
                        {processingId === req.id ? (
                          <RefreshCw size={14} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={16} />
                        )}
                        <span>{t('subscription.requests.approve_activate')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={processingId === req.id}
                        onClick={() => setRejectingReq(req)}
                        className="px-4 py-2.5 bg-[var(--seen-danger-bg)] hover:bg-danger/20 text-danger rounded-2xl text-sm font-black flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 border border-danger/20"
                      >
                        <XCircle size={16} />
                        <span>{t('saas.reject')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Proof Viewer Modal */}
      {selectedProofUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-3xl w-full border border-border shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h4 className="text-base font-black text-content flex items-center gap-2">
                <FileText size={20} className="text-brand" />
                <span>{t('subscription.requests.proof_modal_title')}</span>
              </h4>
              <button
                onClick={() => setSelectedProofUrl(null)}
                className="p-2 hover:bg-surface-muted rounded-full text-content-muted hover:text-content transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="bg-slate-950 rounded-2xl p-2 flex items-center justify-center min-h-[300px] max-h-[70vh] overflow-auto">
              {selectedProofUrl.startsWith('data:image') || selectedProofUrl.startsWith('http') ? (
                <img
                  src={selectedProofUrl}
                  alt="Proof of Payment"
                  className="max-w-full max-h-[65vh] object-contain rounded-xl"
                />
              ) : (
                <div className="text-white text-center p-8 space-y-3">
                  <FileText size={48} className="mx-auto text-brand" />
                  <p className="text-sm font-bold">{t('subscription.requests.proof_is_document')}</p>
                  <a
                    href={selectedProofUrl}
                    download="proof_of_payment"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand text-white rounded-xl text-sm font-black shadow-lg"
                  >
                    <Download size={16} />
                    <span>{t('subscription.requests.download_document')}</span>
                  </a>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <a
                href={selectedProofUrl}
                target="_blank"
                rel="noreferrer"
                download="proof_of_payment.png"
                className="px-4 py-2 bg-surface-muted hover:bg-border text-content text-sm font-bold rounded-xl flex items-center gap-2 cursor-pointer"
              >
                <Download size={14} />
                <span>{t('subscription.requests.open_new_tab_download')}</span>
              </a>

              <button
                onClick={() => setSelectedProofUrl(null)}
                className="px-6 py-2 bg-brand text-white text-sm font-black rounded-xl cursor-pointer"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Reason Modal */}
      {rejectingReq && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h4 className="text-base font-black text-danger flex items-center gap-2">
                <AlertCircle size={20} />
                <span>{t('subscription.requests.reject_title')}</span>
              </h4>
              <button
                onClick={() => setRejectingReq(null)}
                className="text-content-muted hover:text-content font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-sm font-bold text-content-muted">
              {t('subscription.requests.reject_confirm_text', { name: rejectingReq.tenant_name })}
            </p>

            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder={t('subscription.requests.reject_reason_placeholder')}
              className="w-full p-3.5 bg-surface-muted border border-border rounded-2xl text-sm font-bold text-content focus:border-danger focus:outline-none resize-none"
            />

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRejectingReq(null)}
                className="flex-1 py-3 bg-surface-muted hover:bg-border text-content font-bold rounded-xl text-sm cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="flex-1 py-3 bg-danger hover:bg-danger/90 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-danger/20 cursor-pointer"
              >
                <span>{t('subscription.requests.confirm_reject')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
