import { ArrowDownLeft, ArrowUpRight, SlidersHorizontal, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Customer } from '../../types';

/**
 * The four numbers over «العملاء» (moved out of Customers.tsx, seen-mobile-first-task.md): all, the filter's,
 * who owes, whom the shop owes. Four in a row only when each card has room for its title on one line: on a
 * tablet "إجمالي / العملاء" broke (seen-merchant-trial-test-2026-11-26.md, phase 4).
 */
export function CustomersStats({ customers, filteredCustomers, customerBalances }: { customers: Customer[]; filteredCustomers: Customer[]; customerBalances: Record<string, number> }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 main-1024:grid-cols-4 gap-3">
      <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-brand/20">
        <div className="w-9 h-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
          <Users size={16} />
        </div>
        <div className="min-w-0">
          <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('dashboard.total_customers')}</span>
          <span className="text-sm main-640:text-base font-black text-content mt-1 block">{customers.length}</span>
        </div>
      </div>
      
      <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-brand/20">
        <div className="w-9 h-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
          <SlidersHorizontal size={16} />
        </div>
        <div className="min-w-0">
          <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('customers.filter_results')}</span>
          <span className="text-sm main-640:text-base font-black text-brand mt-1 block">{filteredCustomers.length}</span>
        </div>
      </div>

      <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-danger/20">
        <div className="w-9 h-9 rounded-xl bg-[var(--seen-danger-bg)] text-danger flex items-center justify-center shrink-0">
          <ArrowDownLeft size={16} />
        </div>
        <div className="min-w-0">
          <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('customers.stat_debtors')}</span>
          <span className="text-sm main-640:text-base font-black text-danger mt-1 block">
            {customers.filter(c => (customerBalances[c.id] || 0) > 0).length}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-success/20">
        <div className="w-9 h-9 rounded-xl bg-[var(--seen-success-bg)] text-success flex items-center justify-center shrink-0">
          <ArrowUpRight size={16} />
        </div>
        <div className="min-w-0">
          <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('customers.stat_creditors')}</span>
          <span className="text-sm main-640:text-base font-black text-success mt-1 block">
            {customers.filter(c => (customerBalances[c.id] || 0) < 0).length}
          </span>
        </div>
      </div>
    </div>
  );
}
