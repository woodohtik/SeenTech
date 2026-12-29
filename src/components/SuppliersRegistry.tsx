import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Building, Search, ExternalLink, BookOpen, Edit2, Trash2, Phone, ShieldCheck, FileSpreadsheet, Plus } from 'lucide-react';
import { Icon } from './ui/Icon';
import { getSupplierTransactions } from '../services/supplierAccountsService';
import { SupplierTransaction } from '../types/supplierLedger';
import { Supplier } from '../types';
import { PriceDisplay } from './PriceDisplay';
import { cn } from '../lib/utils';
import { useTranslation } from 'react-i18next';
import { useToast } from '../contexts/ToastContext';
import { AlertTriangle } from 'lucide-react';
import { supplierAccountTotals, type SupplierAccountTotals } from '../utils/supplierAccount';
import { SupplierStatusBadge } from './suppliers/SupplierStatusBadge'; import { SupplierCards } from './suppliers/SupplierCards'; import { DesktopOnly } from './mobile/ShellOnly';

interface SuppliersRegistryProps {
  suppliers: Supplier[];
  tenantId: string;
  searchTerm: string;
  onSelectLedger: (supplier: Supplier) => void;
  onOpenPayout: (supplier: Supplier) => void;
  onEdit: (supplier: Supplier) => void;
  onDelete: (id: string) => void;
  /** Shown in this card, under its title, when there are no suppliers (seen-full-live-test-2026-12-13-task.md, ت19). */
  empty?: React.ReactNode;
}

export default function SuppliersRegistry({
  suppliers,
  tenantId,
  searchTerm,
  onSelectLedger,
  onOpenPayout,
  onEdit,
  onDelete,
  empty,
}: SuppliersRegistryProps) {
  const { t } = useTranslation();
  const { handleError } = useToast();
  // Each supplier's purchases, money paid and goods returned, from its ledger
  // lines. A return is not money paid (seen-live-audit-round3-2026-12-03-task.md M4).
  const [aggregates, setAggregates] = useState<Record<string, SupplierAccountTotals>>({});
  // Suppliers whose aggregate computation actually failed (as opposed to
  // legitimately having none yet) -- the table shows a distinct warning
  // indicator for these instead of silently falling back to a number that
  // looks like a real total (seen-error-messages-task.md: a supplier used
  // to be able to show "nothing owed" purely because the calculation
  // failed, not because it was actually zero).
  const [failedSupplierIds, setFailedSupplierIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const computeAggregatesForSuppliers = async () => {
      const result: Record<string, SupplierAccountTotals> = {};
      const failed = new Set<string>();

      for (const supplier of suppliers) {
        try {
          const txs = await getSupplierTransactions(
            supplier.id,
            tenantId,
            supplier.name,
            supplier.balance
          );

          result[supplier.id] = supplierAccountTotals(txs);
        } catch (err) {
          console.error(`Error computing aggregates for supplier ${supplier.id}:`, err);
          failed.add(supplier.id);
        }
      }
      setAggregates(result);
      setFailedSupplierIds(failed);
      if (failed.size > 0) {
        handleError(
          new Error(`Failed to compute aggregates for ${failed.size} supplier(s)`),
          t('procurement.supplier_aggregates_failed', 'تعذّر حساب إجمالي المشتريات/المسدَّد لبعض الموردين — الأرقام المعروضة لهم قد لا تكون دقيقة')
        );
      }
    };

    if (suppliers.length > 0) {
      computeAggregatesForSuppliers();
    }
  }, [suppliers, tenantId]);

  return (
    <div className="bg-surface border border-border rounded-3xl shadow-sm overflow-hidden font-sans text-right max-lg:overflow-visible max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none" dir="rtl">
      
      {/* Title bar */}
      <DesktopOnly><div className="max-lg:hidden p-5 border-b border-danger/20 flex flex-col main-720:flex-row justify-between items-start main-720:items-center gap-3 bg-surface-muted/50">
        <div>
          <h2 className="text-sm font-black text-content flex items-center gap-2">
            <span className="w-1.5 h-6 bg-danger rounded-full inline-block" />
            <span>{t('procurement.registry_title', 'بيانات المديونيات وأرصدة الموردين')}</span>
          </h2>
          <p className="text-sm text-content-muted font-bold mt-1">{t('procurement.registry_subtitle', 'تتبع إجمالي المشتريات والمبالغ المسددة وأرصدة الذمم والديون القائمة')}</p>
        </div>
      </div></DesktopOnly>

      {/* No suppliers: the empty state here, with no table header (ت19). */}
      {suppliers.length === 0 && empty}

      {/* Main Datatable & Mobile Cards */}
      {suppliers.length > 0 && <>
      <div className="hidden lg:block overflow-x-auto">
        {/* Column titles may wrap and are short; the long names stay as tooltips.
            The table ran past its box at 1280 and cut the "statement" button
            (seen-merchant-trial-test-2026-11-26.md, phase 4). */}
        <table className="w-full text-right border-collapse text-sm [&_td]:whitespace-nowrap [&_td]:!px-3 [&_th]:!px-3">
          <thead>
            <tr className="bg-surface-muted text-sm font-black text-content-muted uppercase border-b border-border/50">
              <th className="p-4 text-right">{t('procurement.supplier_name_contact', 'اسم المورد والمسؤول')}</th>
              <th className="p-4 text-center"><span title={t('procurement.total_purchases', 'إجمالي المشتريات (دائن)')}>{t('procurement.col_total_purchases')}</span></th>
              <th className="p-4 text-center"><span title={t('procurement.total_paid', 'إجمالي المبالغ المدفوعة (مدين)')}>{t('procurement.col_total_paid')}</span></th>
              <th className="p-4 text-center">{t('procurement.col_total_returned', 'المرتجع')}</th>
              <th className="p-4 text-center"><span title={t('procurement.outstanding_balance', 'الرصيد المتبقي المستحق (الذمة)')}>{t('procurement.col_outstanding_balance')}</span></th>
              <th className="p-4 text-center"><span title={t('procurement.account_status', 'حالة الحساب')}>{t('procurement.col_account_status')}</span></th>
              <th className="p-4 text-center"><span title={t('procurement.actions_and_inventory', 'إجراءات الحساب والجرد')}>{t('procurement.col_actions_and_inventory')}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {suppliers.map((supplier) => {
              const supaId = supplier.id;
              const { purchases: totalPurchases, paid: totalPaid, returned: totalReturned } = aggregates[supaId] || {
                purchases: supplier.balance > 0 ? supplier.balance : 0, paid: 0, returned: 0,
              };
              
              const currentDue = supplier.balance;

              return (
                <tr key={supplier.id} className="hover:bg-surface-muted/30 transition-colors">
                  
                  {/* Name and Phone and Contact */}
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-surface-muted hover:bg-surface-muted rounded-xl border border-border/60 flex items-center justify-center text-content-muted font-black relative shrink-0 transition-all">
                        <Building size={16} />
                      </div>
                      <div className="min-w-0">
                        <span className="font-extrabold text-content block truncate hover:text-danger transition-colors text-sm">
                          {supplier.name}
                        </span>
                        <span className="text-sm text-content-muted font-bold flex items-center gap-1.5 mt-0.5">
                          <span>{t('procurement.contact_person', 'الشخص المسؤول')}: {supplier.contactPerson || '—'}</span>
                          {supplier.phone && (
                            <>
                              <span className="text-content-muted">|</span>
                              <bdi dir="ltr" className="font-mono">{supplier.phone}</bdi>
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Total Credit - Purchases */}
                  <td className="p-4 text-center font-mono font-extrabold text-content">
                    {failedSupplierIds.has(supaId) ? (
                      <span
                        className="inline-flex items-center gap-1 text-warning"
                        title={t('procurement.supplier_aggregate_failed_tooltip', 'تعذّر حساب هذا الرقم — قد لا يكون دقيقاً')}
                      >
                        <AlertTriangle size={14} />
                        <PriceDisplay amount={totalPurchases} />
                      </span>
                    ) : (
                      <PriceDisplay amount={totalPurchases} />
                    )}
                  </td>

                  {/* Money paid, then goods returned */}
                  <td className="p-4 text-center font-mono font-extrabold text-content-muted">
                    <PriceDisplay amount={totalPaid} />
                  </td>
                  <td className="p-4 text-center font-mono font-extrabold text-content-muted">
                    <PriceDisplay amount={totalReturned} />
                  </td>

                  {/* Live Outstanding dues */}
                  <td className="p-4 text-center font-mono font-black text-sm">
                    <span className={cn(
                      "px-2.5 py-1 rounded-lg",
                      currentDue > 0 ? "text-danger bg-danger/10/50" : "text-success bg-success/10/30"
                    )}>
                      <PriceDisplay amount={currentDue} />
                    </span>
                  </td>

                  {/* Status labels */}
                  <td className="p-4 text-center">
                    <SupplierStatusBadge balance={currentDue} />
                  </td>

                  {/* Complete actions suite */}
                  <td className="p-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {/* Statement of accounts / Ledger */}
                      <button
                        onClick={() => onSelectLedger(supplier)}
                        title={t('procurement.statement_of_account', 'كشف الحساب')}
                        className="p-2 bg-surface-muted hover:bg-border text-content border border-border/80 hover:border-border rounded-xl text-sm font-black flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <BookOpen size={13} className="text-danger" />
                        <span>{t('procurement.statement_of_account_short', 'كشف حساب')}</span>
                      </button>

                      {/* Cash out voucher */}
                      <button
                        onClick={() => onOpenPayout(supplier)}
                        title={t('procurement.payout_voucher', 'سند صرف')}
                        className="p-2 bg-content hover:bg-content/90 text-white rounded-xl text-sm font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                      >
                        <Icon name="seen-riyal" size={14} />
                        <span>{t('procurement.payout_voucher', 'سند صرف')}</span>
                      </button>

                      {/* Edit */}
                      <button
                        onClick={() => onEdit(supplier)}
                        aria-label={t('procurement.edit_supplier', 'تعديل')}
                        className="min-w-11 min-h-11 flex items-center justify-center p-2 text-content-muted hover:text-content bg-surface hover:bg-surface-muted border border-border rounded-xl transition-all cursor-pointer"
                      >
                        <Edit2 size={13} />
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => onDelete(supplier.id)}
                        aria-label={t('common.delete')}
                        className="min-w-11 min-h-11 flex items-center justify-center p-2 text-content-muted hover:text-danger bg-surface hover:bg-danger/10 border border-border rounded-xl transition-all cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>

                </tr>
              );
            })}

          </tbody>
        </table>
      </div>

      {/* Under 1024: a card per supplier and its sheet (seen-mobile-first-task.md, phase 2). */}
      <SupplierCards suppliers={suppliers} onSelectLedger={onSelectLedger} onOpenPayout={onOpenPayout} onEdit={onEdit} onDelete={onDelete} />
      </>}
    </div>
  );
}
