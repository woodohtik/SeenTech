import { OccasionBadges } from './OccasionBadges';
import React from 'react';
import { customerTotalDue, orderBadgeDue } from '../../utils/orderDues';
import { ShoppingBag, Calendar, CheckCircle2, AlertCircle, ChevronDown, Trash2, Printer, Eye, CreditCard, Info, Zap } from 'lucide-react';
import { Customer } from '../../types';
import { cn, formatCurrency, getCurrencySymbol } from '../../lib/utils';
import { motion } from 'motion/react';
import DateTimeDisplay from '../DateTimeDisplay';
import { isRtlLang } from '../../lib/direction';
import { getOrderStatusDisplay } from '../orderStatusConfig';
import type { Order } from '../../types';
import type { TFunction, i18n } from 'i18next';
import type { WorkflowStage } from '../../types/expansion';
import type { JSX } from 'react';
import { orderPaymentLabel } from '../../utils/paymentStatus';
import OrderSheetButton from './OrderSheetButton';
import { orderSheetPieces } from './orderMeasurementSheet';
import type { MeasurementUnit } from '../../utils/measurementUnits'; import { ordersEmpty, type OrdersEmpty } from './ordersEmpty';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface OrdersListProps {
  filteredOrders: Order[];
  t: TFunction<"translation", undefined>;
  pagedOrders: Order[];
  unpaidOrdersByCustomer: Map<string, Order[]>;
  workflowStages: WorkflowStage[];
  selectedOrder: Order | null;
  openDetails: (order: Order) => void;
  customers: Customer[];
  setDueDetailsCustomer: React.Dispatch<React.SetStateAction<Customer | null>>;
  money: (amount: number | null | undefined) => JSX.Element;
  setOpenStatusDropdownId: React.Dispatch<React.SetStateAction<string | null>>;
  openStatusDropdownId: string | null;
  canUpdateStatus: boolean;
  i18n: i18n;
  statusOptions: string[];
  updateStatus: (id: string, status: string, notes?: string | undefined) => Promise<void>;
  canViewInvoice: boolean;
  openInvoiceView: (order: Order) => void; /** The empty state's action; absent without orders.create. */ onCreate?: () => void;
  handlePrintOrder: (order: Order) => Promise<void>;
  canViewDetails: boolean;
  canDelete: boolean;
  handleDelete: (id: string, orderNumber: string) => Promise<void>;
  /** The measurements an order shows; absent for whoever may not see them (no «ورقة المقاسات» ruler). */
  orderMeasurements?: (order: Order) => object | null | undefined;
  measurementUnit?: MeasurementUnit;
  empty?: OrdersEmpty; /** What the empty list says, by tab and filters (ordersEmpty, ت8). */
}
export default function OrdersList({ onCreate, empty = ordersEmpty('active', false, false), filteredOrders, t, pagedOrders, unpaidOrdersByCustomer, workflowStages, selectedOrder, openDetails, customers, setDueDetailsCustomer, money, setOpenStatusDropdownId, openStatusDropdownId, canUpdateStatus, i18n, statusOptions, updateStatus, canViewInvoice, openInvoiceView, handlePrintOrder, canViewDetails, canDelete, handleDelete, orderMeasurements, measurementUnit = 'cm' }: OrdersListProps) {
  return (
    <div className="grid grid-cols-1 gap-4">
      {filteredOrders.length === 0 ? (
        <div className="p-12 text-center bg-surface border border-border rounded-2xl shadow-sm flex flex-col items-center justify-center">
          <div className="w-16 h-16 rounded-2xl bg-surface-muted border border-border flex items-center justify-center mb-4 text-content-muted/80">
            <ShoppingBag size={32} />
          </div>
          <h3 className="text-lg font-black text-content mb-1">{t(empty.title)}</h3>
          <p className="text-sm text-content-muted font-bold max-w-sm">{t(empty.desc)}</p>
          {onCreate && empty.action && (
            <button type="button" onClick={onCreate} className="mt-6 h-12 bg-brand text-white px-6 rounded-2xl font-black hover:bg-brand/90 transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-brand/10">{t(empty.action)}</button>
          )}
        </div>
      ) : (
        pagedOrders.map((order, index) => {
          const customerUnpaid = order.customerId ? (unpaidOrdersByCustomer.get(order.customerId) || []) : [];
          // The badge: this order's own remainder; the customer's whole debt opens from it
          // (seen-merchant-trial-test-2026-11-26.md, phase 3 item 9).
          const totalUnpaid = customerTotalDue(customerUnpaid);
          const orderDue = orderBadgeDue(order);
          const statusDisplay = getOrderStatusDisplay(order.status, workflowStages);
          return (
            <motion.div
              layout
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index * 0.03, 0.3) }}
              key={order.id}
              className={cn(
                "p-3.5 main-640:p-4 main-900:p-6 rounded-2xl main-640:rounded-3xl border transition-all duration-200 group relative overflow-visible z-10 hover:z-30",
                // Selected: one brand-coloured border on the same white card,
                // not a grey fill with a ring and a heavy shadow (founder, 2026-11-20).
                selectedOrder?.id === order.id
                  ? "bg-surface border-brand shadow-sm"
                  : "bg-surface border-border shadow-sm hover:border-brand/30"
              )}
            >
              {/* Selection indicator: a short bar inside the card's start edge.
                  It used to run the full height at the physical right with
                  square corners, so it stuck out past the rounded card. */}
              {selectedOrder?.id === order.id && (
                <motion.div
                  layoutId="selected-indicator"
                  aria-hidden="true"
                  className="absolute start-0 inset-y-4 w-1 rounded-e-full bg-brand"
                />
              )}
              {/* MOBILE & TABLET LAYOUT (< lg) */}
              <div className="flex main-900:hidden flex-col gap-3">
                {/* Top Bar: Customer Name & Status / Main Actions */}
                <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={cn(
                      "w-9 h-9 main-640:w-10 main-640:h-10 rounded-xl flex items-center justify-center shrink-0 shadow-inner",
                      statusDisplay.bgColor,
                      statusDisplay.color
                    )}>
                      {React.createElement(statusDisplay.icon, { size: 20 })}
                    </div>
                    <div className="min-w-0 flex flex-col justify-center cursor-pointer" onClick={() => openDetails(order)}>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-black text-content truncate hover:text-brand transition-colors">
                          {order.customerName}
                        </h3>
                        <OccasionBadges order={order as any} />
                        <span className="text-sm bg-surface-muted text-content-muted px-2 py-0.5 rounded-md font-bold shrink-0 border border-border/60">
                          #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        {orderDue > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const matchingCustomer = customers.find(c => c.id === order.customerId) || {
                                id: order.customerId,
                                name: order.customerName,
                                phone: order.customerPhone || ''
                              } as Customer;
                              setDueDetailsCustomer(matchingCustomer);
                            }}
                            className="flex items-center gap-1 bg-[var(--seen-danger-bg)] text-danger border border-danger/20 px-1.5 py-0.5 min-h-6 rounded-md text-sm font-black shrink-0 animate-pulse"
                            title={t('orders.order_due_badge_title', { total: `${formatCurrency(totalUnpaid)} ${getCurrencySymbol()}` })}
                          >
                            <AlertCircle size={10} />
                            {money(orderDue)}
                          </button>
                        )}
                        {order.isTest && (
                          <span className="text-sm bg-[var(--seen-danger-bg)] text-danger px-1.5 py-0.5 rounded-md font-black flex items-center gap-0.5 shrink-0">
                            <Zap size={8} />
                            {t('orders.test_data_badge')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {/* Status badge trigger on mobile header */}
                  <div className="relative shrink-0">
                    <button 
                      type="button"
                      disabled={order.status === 'delivered'}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenStatusDropdownId(openStatusDropdownId === order.id ? null : order.id);
                      }}
                      className={cn(
                        "px-2.5 py-1.5 rounded-xl text-sm font-black flex items-center gap-1.5 transition-all shadow-xs border border-border/60",
                        statusDisplay.bgColor,
                        statusDisplay.color
                      )}
                    >
                      <span className={cn("w-1.5 h-1.5 rounded-full animate-pulse", statusDisplay.color.replace('text', 'bg'))} />
                      <span>{t(statusDisplay.labelKey)}</span>
                      {order.status !== 'delivered' && canUpdateStatus && <ChevronDown size={12} className="opacity-60" />}
                    </button>
                    {order.status !== 'delivered' && canUpdateStatus && openStatusDropdownId === order.id && (
                      <div role="menu" aria-label={t('orders.update_status')} className={cn(
                        "absolute top-full mt-2 w-48 bg-surface rounded-2xl shadow-2xl border border-border py-2 z-50 backdrop-blur-xl",
                        isRtlLang(i18n.language) ? "left-0" : "right-0"
                      )}>
                        {statusOptions.map((status) => {
                          const cfg = getOrderStatusDisplay(status, workflowStages);
                          return (
                            <button
                              key={status} role="menuitem"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateStatus(order.id, status);
                              }}
                              className={cn(
                                "w-full px-3 py-2 text-sm font-bold hover:bg-brand/10 flex items-center justify-between",
                                isRtlLang(i18n.language) ? "text-right" : "text-left",
                                order.status === status ? cfg.color : status === 'cancelled' ? "text-danger" : "text-content-muted", status === 'cancelled' && "mt-1 border-t border-border pt-2.5"
                              )}
                            >
                              <span className="flex items-center gap-2">
                                <cfg.icon size={12} />
                                {t(cfg.labelKey)}
                              </span>
                              {order.status === status && <CheckCircle2 size={12} />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                {/* On a phone one line -- the total, what is left, the date -- instead of four
                    boxes on two rows: three orders on the screen, not one and a half
                    (seen-ui-responsive-alignment-audit-task.md, question 4). */}
                <div className="main-640:hidden flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-black text-brand tabular-nums">{money(order.totalAmount)}</span>
                  {orderBadgeDue(order) > 0 && (
                    <span className="font-bold text-danger tabular-nums">{t('orders.remaining_label')}: {money(orderBadgeDue(order))}</span>
                  )}
                  <DateTimeDisplay date={order.orderDate} showTime={true} inline size="xs" />
                </div>
                {/* Info Grid for Tablet and wider */}
                <div className="hidden main-640:grid grid-cols-2 main-640:grid-cols-4 gap-2 text-sm">
                  {/* Box 1: Order Date */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                      <Calendar size={10} className="text-brand shrink-0" />
                      {t('common.date')}
                    </span>
                    <DateTimeDisplay date={order.orderDate} showTime={true} size="xs" />
                  </div>
    
                  {/* Box 2: Payment Method */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                      <CreditCard size={10} className="text-brand shrink-0" />
                      {t('orders.payment_method')}
                    </span>
                    <span className="font-bold text-content text-sm truncate">
                      {orderPaymentLabel(order, t, true)}
                    </span>
                  </div>
    
                  {/* Box 3: Total Amount */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                      <ShoppingBag size={10} className="text-brand shrink-0" />
                      {t('common.total')}
                    </span>
                    <span className="font-black text-brand text-sm">
                      {money(order.totalAmount)}
                    </span>
                  </div>
    
                  {/* Box 4: Balance / Remaining */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted">
                      {t('orders.remaining_label')}
                    </span>
                    <div>
                      {orderBadgeDue(order) > 0 ? (
                        <span className="bg-[var(--seen-danger-bg)] text-danger border border-danger/20 px-2 py-0.5 rounded-md text-sm font-black inline-flex items-center gap-1 truncate">
                          <span className="w-1.5 h-1.5 bg-danger rounded-full animate-pulse shrink-0" />
                          {money(order.remainingAmount)}
                        </span>
                      ) : (
                        <span className="bg-[var(--seen-success-bg)] text-success border border-success/20 px-2 py-0.5 rounded-md text-sm font-black inline-flex items-center gap-1 truncate">
                          <span className="w-1.5 h-1.5 bg-success rounded-full shrink-0" />
                          {t('orders.fully_paid')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
    
                {/* Footer Actions for Mobile & Tablet */}
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border/40 text-sm">
                  <div className="flex items-center gap-1.5">
                    {canViewInvoice && (<>
                    <button 
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openInvoiceView(order);
                      }}
                      className="px-2.5 py-1.5 bg-brand/10 text-brand hover:bg-brand hover:text-white rounded-xl transition-all flex items-center gap-1.5 font-bold text-sm"
                    >
                      <Eye size={14} />
                      <span>{t('orders.invoice')}</span>
                    </button>
    
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handlePrintOrder(order);
                      }}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all border border-border/40"
                      title={t('orders.quick_print')}
                    >
                      <Printer size={16} />
                    </button>
                    </>)}
                    {/* seen-order-sheet-untaxed-invoice-task.md, question 6. */}
                    {orderMeasurements && <OrderSheetButton order={order} pieces={orderSheetPieces(order, orderMeasurements(order))} unit={measurementUnit} variant="mobile" />}
                    {canViewDetails && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDetails(order);
                      }}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all border border-border/40"
                      title={t('orders.details')}
                    >
                      <Info size={16} />
                    </button>
                    )}
                  </div>
    
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(order.id, order.orderNumber?.toString() || order.id);
                      }}
                      disabled={order.status === 'delivered'}
                      className={cn(
                        "min-w-[40px] min-h-[40px] flex items-center justify-center ms-2 transition-all rounded-xl border border-border/40",
                        order.status === 'delivered'
                          ? "text-content-muted/20 cursor-not-allowed"
                          : "text-content-muted hover:text-danger hover:bg-danger/10 hover:border-danger/20"
                      )}
                      title={t('orders.delete_order')}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
    
              {/* DESKTOP LAYOUT (main-900:flex) */}
              <div className="hidden main-900:flex main-900:items-center main-900:justify-between main-900:gap-6">
                <div className="flex items-center gap-5">
                  <div className={cn(
                    "w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-500 group-hover:scale-105 group-hover:rotate-3 shrink-0",
                    statusDisplay.bgColor,
                    statusDisplay.color
                  )}>
                    {React.createElement(statusDisplay.icon, { size: 32 })}
                  </div>
                  <div className="cursor-pointer" onClick={() => openDetails(order)}>
                    <div className="flex items-center gap-3 flex-wrap">
                      <h3 className="text-xl font-black text-content">
                        {order.customerName}
                      </h3>
                      <OccasionBadges order={order as any} />
                      {orderDue > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const matchingCustomer = customers.find(c => c.id === order.customerId) || {
                              id: order.customerId,
                              name: order.customerName,
                              phone: order.customerPhone || ''
                            } as Customer;
                            setDueDetailsCustomer(matchingCustomer);
                          }}
                          className="flex items-center gap-1 bg-[var(--seen-danger-bg)] hover:bg-danger/20 text-danger border border-danger/20 px-2.5 py-1 min-h-6 rounded-full text-sm font-black transition-all animate-pulse"
                          title={t('orders.order_due_badge_title', { total: `${formatCurrency(totalUnpaid)} ${getCurrencySymbol()}` })}
                        >
                          <AlertCircle size={14} className="text-danger" />
                          <span>{money(orderDue)}</span>
                        </button>
                      )}
                      <span className="text-sm bg-surface-muted text-content-muted px-3 py-1 rounded-full font-black uppercase border border-border">
                        #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                      </span>
                      {order.isTest && (
                        <span className="text-sm bg-[var(--seen-danger-bg)] text-danger px-2 py-0.5 rounded-full font-black uppercase flex items-center gap-1">
                          <Zap size={10} />
                          {t('orders.test_data_badge')}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 main-640:gap-4 mt-2 text-sm text-content-muted">
                      <span className="flex items-center gap-1.5 font-bold">
                        <Calendar size={16} className="text-brand shrink-0" />
                        <DateTimeDisplay date={order.orderDate} showTime={true} size="xs" />
                      </span>
                      <div className="w-1 h-1 bg-border rounded-full hidden main-640:block" />
                      <span className="text-sm font-bold bg-surface-muted px-2.5 py-1 rounded-lg border border-border flex items-center gap-1">
                        <CreditCard size={12} className="text-brand" />
                        {orderPaymentLabel(order, t)}
                      </span>
                      <div className="w-1 h-1 bg-border rounded-full hidden main-640:block" />
                      <span className="font-black text-brand text-lg tabular-nums">
                        {money(order.totalAmount)}
                      </span>
                    </div>
                  </div>
                </div>
    
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 bg-surface-muted/50 p-1 rounded-2xl border border-border">
                    {canViewInvoice && (<>
                    <button
                      onClick={() => {
                        openInvoiceView(order);
                      }}
                      className="px-3 py-2 text-brand hover:bg-brand hover:text-white rounded-xl transition-all flex items-center gap-2 font-black text-sm"
                      title={t('orders.view_invoice')}
                    >
                      <Eye size={16} />
                      <span>{t('orders.invoice')}</span>
                    </button>
    
                    <button
                      onClick={() => void handlePrintOrder(order)}
                      className="p-2 text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all"
                      title={t('orders.quick_print')}
                    >
                      <Printer size={18} />
                    </button>
                    </>)}
                    {orderMeasurements && <OrderSheetButton order={order} pieces={orderSheetPieces(order, orderMeasurements(order))} unit={measurementUnit} />}
                    {canViewDetails && (
                    <button 
                      onClick={() => openDetails(order)}
                      className="p-2 text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all"
                      title={t('orders.details')}
                    >
                      <Info size={18} />
                    </button>
                    )}
                  </div>
    
                  <div className="relative">
                    {openStatusDropdownId === order.id && (
                      <div 
                        className="fixed inset-0 z-20 bg-transparent" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenStatusDropdownId(null);
                        }} 
                      />
                    )}
                    <motion.button 
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={order.status === 'delivered'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (openStatusDropdownId === order.id) {
                          setOpenStatusDropdownId(null);
                        } else {
                          setOpenStatusDropdownId(order.id);
                        }
                      }}
                      className={cn(
                        // One width for every stage, so each row's buttons start at the same place (audit finding 11).
                        "w-44 justify-between px-4 py-2.5 rounded-2xl text-sm font-black flex items-center gap-3 transition-all shadow-sm relative z-30",
                        statusDisplay.bgColor,
                        statusDisplay.color,
                        order.status === 'delivered' ? "cursor-not-allowed opacity-80" : "hover:shadow-lg hover:shadow-brand/5 border border-brand/10 cursor-pointer"
                      )}
                    >
                      <div className={cn("w-2 h-2 rounded-full animate-pulse", statusDisplay.color.replace('text', 'bg'))} />
                      <span>{t(statusDisplay.labelKey)}</span>
                      {order.status !== 'delivered' && canUpdateStatus && <ChevronDown size={14} className="opacity-50" />}
                    </motion.button>
    
                    {order.status !== 'delivered' && canUpdateStatus && openStatusDropdownId === order.id && (
                      <div role="menu" aria-label={t('orders.update_status')} className={cn(
                        "absolute top-full mt-2 w-56 bg-surface rounded-3xl shadow-2xl border border-border/50 py-3 z-30 animate-in fade-in zoom-in duration-200 backdrop-blur-xl",
                        isRtlLang(i18n.language) ? "right-0" : "left-0"
                      )}>
                        <div className="px-4 py-2 mb-2 border-b border-border/50">
                          <span className="text-sm font-black text-content-muted uppercase">{t('orders.update_status')}</span>
                        </div>
                        {statusOptions.map((status) => {
                          const cfg = getOrderStatusDisplay(status, workflowStages);
                          return (
                            <button
                              key={status} role="menuitem" type="button"
                              onClick={() => updateStatus(order.id, status)}
                              className={cn(
                                "w-full px-4 py-2.5 text-sm font-black hover:bg-brand/5 transition-all flex items-center justify-between group/item",
                                isRtlLang(i18n.language) ? "text-right" : "text-left",
                                order.status === status ? cfg.color : status === 'cancelled' ? "text-danger" : "text-content-muted hover:text-brand", status === 'cancelled' && "mt-1 border-t border-border"
                              )}
                            >
                              <div className="flex items-center gap-3">
                                <cfg.icon size={14} className={cn("transition-transform group-hover/item:scale-110", order.status === status ? cfg.color : "text-content-muted/80")} />
                                {t(cfg.labelKey)}
                              </div>
                              {order.status === status && <CheckCircle2 size={12} />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
    
                  {canDelete && (
                    <button
                      onClick={() => handleDelete(order.id, order.orderNumber?.toString() || order.id)}
                      disabled={order.status === 'delivered'}
                      className={cn(
                        "p-2.5 transition-all rounded-2xl border border-transparent",
                        order.status === 'delivered'
                          ? "text-content-muted/20 cursor-not-allowed"
                          : "text-content-muted hover:text-danger hover:bg-danger/10 hover:border-danger/20"
                      )}
                      title={t('orders.delete_order')}
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })
      )}
    </div>
  );
}
