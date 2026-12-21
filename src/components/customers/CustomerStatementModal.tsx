import React, { useState } from 'react';
import { useVerticalTerms } from '../../hooks/useVerticalTerms';
import { useTranslation } from 'react-i18next';
import DateTimeDisplay from '../DateTimeDisplay';
import { History, ShoppingBag, ChevronDown, ChevronUp, X, FileText, AlertCircle, Printer, CreditCard } from 'lucide-react';
import { dbRefusalMessage } from '../../lib/appErrors';
import { Customer, Order } from '../../types';
import { motion } from 'motion/react';
import { PriceDisplay } from '../PriceDisplay';
import { IconInput } from '../ui/IconInput';
import { useStaff } from '../../contexts/StaffContext';
import { useToast } from '../../contexts/ToastContext';
import { logEmployeeAction } from '../../services/employeeAuditService';
import { ResponsiveTable } from '../ui/ResponsiveTable';
import { cn } from '../../lib/utils';
import { isRtlLang } from '../../lib/direction';
import { getOpenShiftId } from '../../utils/shiftHelper';
import { useShiftGate } from '../shift/useShiftGate';
import { SettlePaymentMethods, type SettleMethod } from '../orders/SettlePaymentMethods';
import { SplitPaymentFields } from '../orders/SplitPaymentFields';
import { recordOrderPayment } from '../orders/recordOrderPayment';
import { splitParts } from '../../utils/splitPayment';
import { useStatementInvoice } from './useStatementInvoice';

const CustomerStatementModal = ({
  customer,
  orders,
  onClose,
  onRefresh,
  tenantId, canViewInvoice = false
}: {
  customer: Customer;
  orders: Order[];
  onClose: () => void;
  onRefresh: () => void;
  tenantId: string; /** invoices.view: the paid order's invoice opens by itself. */ canViewInvoice?: boolean;
}) => {
  const tv = useVerticalTerms();
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);

  const { currentStaff } = useStaff();
  const shiftGate = useShiftGate(tenantId);
  const { showPaidInvoice, invoiceWindow } = useStatementInvoice(tenantId, canViewInvoice);
  const { error: toastError, success: toastSuccess } = useToast();

  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  // What the rest is paid with: the same four as «استكمال الدفع» (seen-split-payment-task.md, phase 2 d).
  const [payMethod, setPayMethod] = useState<SettleMethod>('cash');
  const [payCash, setPayCash] = useState(0); // «نقدي + شبكة»: the cash part; the network is the rest
  const paySplit = splitParts(payAmount, payCash);
  const [isPaying, setIsPaying] = useState(false);

  // Financial calculations
  const totalPurchases = orders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
  const totalPaid = orders.reduce((sum, o) => sum + (Number(o.paidAmount) || 0), 0);
  const netBalance = orders.reduce((sum, o) => sum + (Number(o.remainingAmount) || 0), 0);

  const handlePrint = () => window.print();

  const handlePaymentSubmit = async (order: Order) => {
    if (payAmount <= 0) return;
    // No open shift: «افتح الوردية» here, not the database's refusal (seen-remove-pos-mens-tailoring-task.md, phase 2).
    if ((await shiftGate.ensure()) !== 'open') return;
    setIsPaying(true);
    try {
      // record_order_payment (20261115040000) locks the order row, caps the amount at the live
      // remaining balance, and writes the payments and order_history rows. This used to write
      // orders.paid_amount directly (status-review-2026-11-17/C-sprint2-4.md, finding A2).
      const operationId = globalThis.crypto.randomUUID();
      // seen-status-fix-regressions-task.md item 5: attribute this cash to
      // the staff member's own open shift (if any), same as Orders.tsx/POS.tsx.
      const shiftId = await getOpenShiftId(tenantId, currentStaff?.id);
      // One way: record_order_payment; cash + network: both parts in one call, or neither.
      const { data: paid, parts } = await recordOrderPayment({ operationId, orderId: order.id, amount: payAmount, method: payMethod, cash: payCash, shiftId, t: t as any,
        note: (m) => t('orders.payment_note', { amount: payAmount, method: t(`common.payment_methods.${m}`) }) });

      // Log action for audit trail
      try {
        await logEmployeeAction(
          tenantId,
          currentStaff?.id || '',
          currentStaff?.name || t('permissions.roles.owner.name'),
          'update_order_payment',
          t('customers.audit_pay_remaining', { amount: payAmount, invoice: order.orderNumber || order.id.slice(-6).toUpperCase() })
        );
      } catch (logErr) {
        console.error('Error logging payment action:', logErr);
      }

      toastSuccess(t('orders.payment_success_toast'));
      setPayingOrderId(null); setPayAmount(0);
      onRefresh();
      showPaidInvoice(order, paid, parts);
    } catch (err) {
      console.error('Error updating payment:', err);
      // The server's own reason when it refuses on purpose (no open shift,
      // more than what is left, ...), P1.3.
      toastError(dbRefusalMessage(err) ?? t('orders.payment_error_toast'));
    } finally {
      setIsPaying(false);
    }
  };

  // مستخرَجة لتُستدعى من كل من صف الجدول الموسَّع (سطح المكتب) وبطاقة الجوال
  // (seen-tablet-mobile-ux-review.md بند 6) -- بلا تكرار منطق الدفع نفسه في
  // مكانين، خاصة أنه يعالج تحصيل مبلغ مالي حقيقي.
  const renderLedgerExpandedPanel = (order: Order) => (
    <div className={cn("grid gap-4", order.remainingAmount > 0 ? "grid-cols-1 main-720:grid-cols-2" : "grid-cols-1")}>

      {/* Order items column */}
      <div className="space-y-2 text-sm">
        <h4 className="font-black text-content-muted border-b border-border/40 pb-1 flex items-center gap-1.5">
          <ShoppingBag size={14} />
          {t('orders.order_items')}
        </h4>
        <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
          {order.items && order.items.length > 0 ? (
            order.items.map((item: any, idx: number) => (
              <div key={idx} className="bg-surface p-2.5 rounded-xl border border-border flex justify-between items-center shadow-sm">
                <div>
                  <p className="font-bold text-content">{item.name || item.thobeType || tv('orders.thobe_custom')}</p>
                  <p className="text-sm text-content-muted">{t('common.quantity')}: {item.quantity || 1}</p>
                </div>
                <p className="font-bold text-brand"><PriceDisplay amount={item.price || item.totalPrice} /></p>
              </div>
            ))
          ) : (
            <p className="text-content-muted italic">{t('orders.no_items_details')}</p>
          )}
        </div>
      </div>

      {/* Pay remaining column */}
      {order.remainingAmount > 0 && (
        <div className="bg-surface p-4 rounded-2xl border border-danger/10 space-y-3.5 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="font-black text-danger border-b border-border/40 pb-1 flex items-center gap-1.5 text-sm mb-3">
              <CreditCard size={14} />
              {t('orders.pay_remaining_title')}
            </h4>

            {payingOrderId === order.id ? (
              <div className="space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-200">
                {/* Payment Amount Input */}
                <IconInput
                  id={`pay-amount-${order.id}`}
                  label={`${t('orders.pay_amount_now')} (${t('common.currency_word')})`}
                  // A NumberField (seen-order-speed-number-fields-task.md, phase 3): held to what is left on leaving it.
                  number={{ kind: 'money', value: payAmount, min: 0, max: order.remainingAmount, onValueChange: (n) => setPayAmount(n ?? 0) }}
                />

                {/* Payment Method Selection */}
                <div className="space-y-1">
                  <label className="text-sm font-black text-content-muted uppercase">
                    {t('orders.payment_method')}
                  </label>
                  <SettlePaymentMethods method={payMethod} onMethod={setPayMethod} />
                </div>
                {payMethod === 'split' && <SplitPaymentFields amount={payAmount} cash={payCash} onCash={setPayCash} idPrefix={`statement-${order.id}`} autoFocus />}

                {/* Buttons */}
                <div className="flex gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => handlePaymentSubmit(order)}
                    disabled={isPaying || payAmount <= 0}
                    className="flex-1 bg-success hover:bg-success/90 text-white py-2 rounded-xl font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-1 cursor-pointer shadow-sm"
                  >
                    {isPaying ? t('orders.processing')
                      : payMethod === 'split' && paySplit.cash > 0 && paySplit.network > 0 ? t('orders.split.confirm', { cash: paySplit.cash.toFixed(2), network: paySplit.network.toFixed(2) })
                      : t('orders.confirm_payment')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPayingOrderId(null); setPayAmount(0); }}
                    className="px-3 py-2 text-content-muted font-bold text-sm hover:bg-surface-muted rounded-xl transition-colors cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-content-muted font-medium text-sm leading-relaxed">
                  {t('orders.remaining_warning')} <span className="font-black text-danger"><PriceDisplay amount={order.remainingAmount} /></span>. {t('orders.pay_help_text')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPayingOrderId(order.id);
                    setPayAmount(order.remainingAmount);
                    setPayMethod('cash');
                  }}
                  className="w-full bg-brand hover:bg-brand/90 text-white py-2.5 rounded-xl font-black text-sm transition-all flex items-center justify-center gap-1.5 shadow-sm hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                >
                  <CreditCard size={14} />
                  {t('orders.pay_remaining')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );

  return (
    <div role="dialog" aria-modal="true" tabIndex={-1} className="outline-none fixed inset-0 z-[150] flex items-end main-640:items-center justify-center p-0 main-640:p-6 overflow-y-auto print:absolute print:inset-0 print:z-[200] print:p-0 print:bg-white print:overflow-visible">
      {/* Background Overlay */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm print:hidden"
        onClick={onClose}
      />
      
      {/* Modal Card Container */}
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className={cn(
          "bg-surface w-full max-w-4xl rounded-t-3xl main-640:rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[92vh] main-640:max-h-[90vh] border border-border print:border-none print:shadow-none print:max-h-none print:rounded-none print:w-full print:static",
          isRtl ? "text-right" : "text-left"
        )}
      >
        {/* Header */}
        <div className="p-4 main-640:p-6 border-b border-border flex justify-between items-center bg-brand/5 print:bg-transparent print:border-b-2 print:border-black">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand text-white rounded-xl print:hidden">
              <FileText size={20} className="main-640:w-6 main-640:h-6" />
            </div>
            <div>
              <h2 className="text-base main-640:text-xl font-black text-content print:text-2xl print:text-black">
                {t('customers.account_statement_title')}
              </h2>
              <p className="text-sm text-content-muted font-bold print:text-black mt-0.5">
                {t('common.customer')}: <span className="font-black text-content print:text-black">{customer.name}</span> | {t('common.phone')}: <span className="font-black"><bdi dir="ltr">{customer.phone}</bdi></span>
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 print:hidden">
            <button 
              onClick={handlePrint}
              className="p-2 bg-brand/10 text-brand hover:bg-brand hover:text-white rounded-xl transition-all flex items-center gap-1.5 text-sm font-bold shadow-sm cursor-pointer"
              title={t('tax_invoices.print')}
            >
              <Printer size={16} />
              <span>{t('tax_invoices.print')}</span>
            </button>
            <button aria-label={t('common.close')} onClick={onClose} className="p-1.5 hover:bg-surface rounded-full transition-colors shadow-sm cursor-pointer min-w-11 min-h-11 inline-flex items-center justify-center">
              <X size={20} className="text-content-muted main-640:w-6 main-640:h-6" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 main-640:p-6 space-y-6 print:overflow-visible print:p-0 print:space-y-4" dir={isRtl ? "rtl" : "ltr"}>
          {/* Printable Header Info (Visible only during print) */}
          <div className="hidden print:block space-y-2 pb-4 border-b border-gray-200">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-xl font-bold text-black">{t('customers.store_statement')}</h2>
                <div className="text-sm text-black flex items-center gap-2 mt-1">
                  <span>{t('customers.statement_date')}:</span>
                  <DateTimeDisplay date={new Date()} showTime={true} size="xs" />
                </div>
              </div>
              <div className="text-end">
                <p className="text-sm font-bold text-black">{customer.name}</p>
                <p className="text-sm text-black"><bdi dir="ltr">{customer.phone}</bdi></p>
                {customer.isB2B && customer.trn && (
                  <p className="text-sm text-black">{t('customers.trn')}: {customer.trn}</p>
                )}
              </div>
            </div>
          </div>

          {/* Financial summary metrics bento block */}
          <div className="grid grid-cols-1 main-640:grid-cols-3 gap-4">
            <div className="bg-surface-muted/50 p-4 rounded-2xl border border-border flex flex-col justify-between print:border-black print:bg-white">
              <span className="text-sm text-content-muted font-black uppercase mb-1 print:text-black">{t('customers.statement_total_purchases')}</span>
              <p className="text-lg main-640:text-2xl font-black text-brand print:text-black">
                <PriceDisplay amount={totalPurchases} />
              </p>
            </div>
            
            <div className="bg-surface-muted/50 p-4 rounded-2xl border border-border flex flex-col justify-between print:border-black print:bg-white">
              <span className="text-sm text-content-muted font-black uppercase mb-1 print:text-black">{t('customers.total_paid')}</span>
              <p className="text-lg main-640:text-2xl font-black text-success print:text-black">
                <PriceDisplay amount={totalPaid} />
              </p>
            </div>

            <div className={cn(
              "p-4 rounded-2xl border flex flex-col justify-between print:border-black print:bg-white",
              netBalance > 0 
                ? "bg-[var(--seen-danger-bg)] border-danger/10 text-danger print:text-black" 
                : netBalance < 0 
                  ? "bg-[var(--seen-success-bg)] border-success/10 text-success print:text-black" 
                  : "bg-surface-muted/50 border-border text-content print:text-black"
            )}>
              <span className="text-sm opacity-80 font-black uppercase mb-1 flex items-center gap-1">
                {netBalance > 0 && <AlertCircle size={12} className="print:hidden" />}
                {t('customers.net_balance')}
              </span>
              <div className="flex items-baseline justify-between">
                <p className="text-lg main-640:text-2xl font-black">
                  <PriceDisplay amount={Math.abs(netBalance)} />
                </p>
                <span className="text-sm font-black px-2 py-0.5 rounded-full bg-white/20 print:border print:border-black print:text-black">
                  {netBalance > 0 
                    ? t('customers.debtor') 
                    : netBalance < 0 
                      ? t('customers.creditor') 
                      : t('customers.balanced')
                  }
                </span>
              </div>
            </div>
          </div>

          {/* Detailed ledger table / list */}
          <div className="space-y-3">
            <h3 className="text-sm font-black text-content-muted flex items-center gap-2 border-b border-border pb-2 print:text-black print:border-black">
              <History size={16} />
              {t('customers.detailed_ledger')}
            </h3>
            
            <div className="rounded-2xl border border-border print:border-black overflow-hidden">
              <ResponsiveTable
                className="print:hidden"
                cards={
                  orders.length > 0 ? (
                    orders.map((order) => {
                      const isExpanded = expandedOrder === order.id;
                      return (
                        <div key={order.id} className={cn(order.remainingAmount > 0 ? "bg-danger/[0.02]" : "")}>
                          <div className="p-4 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-black text-content">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</div>
                              <div className="text-content-muted text-sm mt-0.5"><DateTimeDisplay date={order.orderDate} showTime={true} size="xs" /></div>
                              <span className={cn(
                                "text-sm font-black px-2.5 py-0.5 rounded-full inline-block mt-2",
                                order.status === 'delivered'
                                  ? "bg-[var(--seen-success-bg)] text-success"
                                  : order.status === 'cancelled'
                                    ? "bg-surface-muted text-content-muted"
                                    : "bg-[var(--seen-warning-bg)] text-warning"
                              )}>
                                {order.status === 'delivered'
                                  ? t('common.status_delivered')
                                  : order.status === 'cancelled'
                                    ? t('common.status_cancelled')
                                    : t('common.status_in_progress')
                                }
                              </span>
                            </div>
                            <button
                              onClick={() => setExpandedOrder(isExpanded ? null : order.id)}
                              aria-label={t('saas.details')}
                              className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-brand/10 text-brand rounded-xl transition-colors cursor-pointer shrink-0"
                            >
                              {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                            </button>
                          </div>
                          <div className="px-4 pb-4 grid grid-cols-3 gap-2 text-sm">
                            <div>
                              <div className="text-content-muted font-bold">{t('orders.total')}</div>
                              <div className="font-bold text-content mt-0.5"><PriceDisplay amount={order.totalAmount} /></div>
                            </div>
                            <div>
                              <div className="text-content-muted font-bold">{t('orders.paid')}</div>
                              <div className="font-bold text-success mt-0.5"><PriceDisplay amount={order.paidAmount} /></div>
                            </div>
                            <div>
                              <div className="text-content-muted font-bold">{t('common.remaining')}</div>
                              <div className={cn("font-bold mt-0.5", order.remainingAmount > 0 ? "text-danger" : "text-content-muted")}>
                                <PriceDisplay amount={order.remainingAmount} />
                              </div>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="px-4 pb-4 bg-brand/[0.01] border-t border-border pt-4">
                              {renderLedgerExpandedPanel(order)}
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-8 text-center text-content-muted font-bold italic">
                      {t('customers.no_statement_transactions')}
                    </div>
                  )
                }
                table={
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-surface-muted border-b border-border text-content-muted font-black text-sm print:bg-gray-100 print:text-black print:border-b-2 print:border-black">
                        <th className="p-3 text-start">{t('orders.order_id')}</th>
                        <th className="p-3 text-start">{t('common.date')}</th>
                        <th className="p-3 text-start">{t('orders.total')}</th>
                        <th className="p-3 text-start">{t('orders.paid')}</th>
                        <th className="p-3 text-start">{t('common.remaining')}</th>
                        <th className="p-3 text-start">{t('common.status')}</th>
                        <th className="p-3 text-center print:hidden">{t('saas.details')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border print:divide-black">
                      {orders.length > 0 ? (
                        orders.map((order) => {
                          const isExpanded = expandedOrder === order.id;
                          return (
                            <React.Fragment key={order.id}>
                              <tr className={cn(
                                "hover:bg-brand/5 transition-colors print:hover:bg-transparent",
                                order.remainingAmount > 0 ? "bg-danger/[0.02]" : ""
                              )}>
                                <td className="p-3 font-black text-content print:text-black">
                                  #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                                </td>
                                <td className="p-3 text-content-muted print:text-black text-sm">
                                  <DateTimeDisplay date={order.orderDate} showTime={true} size="xs" />
                                </td>
                                <td className="p-3 font-bold text-content print:text-black">
                                  <PriceDisplay amount={order.totalAmount} />
                                </td>
                                <td className="p-3 font-bold text-success print:text-black">
                                  <PriceDisplay amount={order.paidAmount} />
                                </td>
                                <td className={cn(
                                  "p-3 font-bold",
                                  order.remainingAmount > 0 ? "text-danger print:text-black" : "text-content-muted print:text-black"
                                )}>
                                  <PriceDisplay amount={order.remainingAmount} />
                                </td>
                                <td className="p-3">
                                  <span className={cn(
                                    "text-sm font-black px-2.5 py-0.5 rounded-full inline-block",
                                    order.status === 'delivered'
                                      ? "bg-[var(--seen-success-bg)] text-success print:bg-transparent print:text-black print:border print:border-black"
                                      : order.status === 'cancelled'
                                        ? "bg-surface-muted text-content-muted print:bg-transparent print:text-black print:border print:border-black"
                                        : "bg-[var(--seen-warning-bg)] text-warning print:bg-transparent print:text-black print:border print:border-black"
                                  )}>
                                    {order.status === 'delivered'
                                      ? t('common.status_delivered')
                                      : order.status === 'cancelled'
                                        ? t('common.status_cancelled')
                                        : t('common.status_in_progress')
                                    }
                                  </span>
                                </td>
                                <td className="p-3 text-center print:hidden">
                                  <button
                                    onClick={() => setExpandedOrder(isExpanded ? null : order.id)}
                                    aria-label={t('saas.details')}
                                    className="min-w-[36px] min-h-[36px] flex items-center justify-center mx-auto hover:bg-brand/10 text-brand rounded-lg transition-colors cursor-pointer"
                                  >
                                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                  </button>
                                </td>
                              </tr>

                              {/* Expanded Order Items Row */}
                              {isExpanded && (
                                <tr className="bg-brand/5/20 border-b border-border print:hidden">
                                  <td colSpan={7} className="p-4 bg-brand/[0.01]">
                                    {renderLedgerExpandedPanel(order)}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-content-muted font-bold italic">
                            {t('customers.no_statement_transactions')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                }
              />
              {/* نسخة الطباعة تبقى الجدول الكامل دائماً بلا تفريع بطاقات/جدول */}
              <div className="hidden print:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100 text-black font-black text-sm border-b-2 border-black">
                      <th className="p-3 text-start">{t('orders.order_id')}</th>
                      <th className="p-3 text-start">{t('common.date')}</th>
                      <th className="p-3 text-start">{t('orders.total')}</th>
                      <th className="p-3 text-start">{t('orders.paid')}</th>
                      <th className="p-3 text-start">{t('common.remaining')}</th>
                      <th className="p-3 text-start">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black">
                    {orders.length > 0 ? orders.map((order) => (
                      <tr key={order.id}>
                        <td className="p-3 font-black text-black">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</td>
                        <td className="p-3 text-black text-sm"><DateTimeDisplay date={order.orderDate} showTime={true} size="xs" /></td>
                        <td className="p-3 font-bold text-black"><PriceDisplay amount={order.totalAmount} /></td>
                        <td className="p-3 font-bold text-black"><PriceDisplay amount={order.paidAmount} /></td>
                        <td className="p-3 font-bold text-black"><PriceDisplay amount={order.remainingAmount} /></td>
                        <td className="p-3 text-black">
                          {order.status === 'delivered' ? t('common.status_delivered') : order.status === 'cancelled' ? t('common.status_cancelled') : t('common.status_in_progress')}
                        </td>
                      </tr>
                    )) : (
                      <tr><td colSpan={6} className="p-8 text-center text-black font-bold italic">{t('customers.no_statement_transactions')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 z-10 shrink-0 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] main-640:px-6 main-640:pt-6 main-640:pb-[calc(1.5rem+env(safe-area-inset-bottom))] border-t border-border bg-surface flex justify-end gap-3 print:hidden">
          <button 
            onClick={onClose}
            className="px-6 py-2.5 bg-surface-muted text-content hover:bg-surface border border-border rounded-xl font-bold transition-all text-sm cursor-pointer"
          >
            {t('sales.close')}
          </button>
        </div>
      </motion.div>
      {shiftGate.window}{invoiceWindow}
    </div>
  );
};

export default CustomerStatementModal;
