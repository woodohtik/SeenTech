import React from 'react';
import { useTranslation } from 'react-i18next';
import { Truck, Undo2 } from 'lucide-react';
import Header from '../Header';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useDirection } from '../../lib/direction';
import { StatCard } from '../ui/StatCard';
import { PriceDisplay } from '../PriceDisplay';
import { useAccountantData } from './useAccountantData';
import { HomeEmpty } from './cards/HomeSection';
import { MoneyByMethodCard } from './cards/MoneyByMethodCard';
import { ShiftDifferencesCard } from './cards/ShiftDifferencesCard';
import { VatDueCard } from './cards/VatDueCard';
import { DebtAgingCard } from './cards/DebtAgingCard';
import { CommissionsCard } from './cards/CommissionsCard';

/**
 * The accountant's «الرئيسية»: money only (seen-reports-by-role-study.md,
 * section 3.3, question 10) -- no measurements, no customer list, no
 * workshop. Each part needs its permission: the money dashboard.revenue, the
 * tax reports.tax, the rest reports.financial.
 */
export function AccountantHome({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const can = { money: hasPermission('dashboard.revenue'), tax: hasPermission('reports.tax'), financial: hasPermission('reports.financial') };
  const q = useAccountantData(can.money || can.tax || can.financial ? tenantId : '');
  const d = q.data;

  return (
    <div className="space-y-6" dir={dir} data-testid="accountant-home">
      <Header tenantId={tenantId} title={t('home.accountant_title')} subtitle={t('home.accountant_subtitle')} />
      {q.isError ? <HomeEmpty>{t('home.load_failed')}</HomeEmpty> : !d ? <HomeEmpty>{t('home.loading')}</HomeEmpty> : (
        <>
          {can.money && <MoneyByMethodCard today={d.today} month={d.month} />}
          <div className="grid grid-cols-1 main-1024:grid-cols-2 gap-4">
            {can.financial && <ShiftDifferencesCard shifts={d.shifts} />}
            {can.tax && <VatDueCard vat={d.vat} />}
            {can.money && <DebtAgingCard aging={d.aging} />}
            {can.financial && <CommissionsCard commissions={d.commissions} />}
          </div>
          {can.financial && (
            <div className="grid grid-cols-1 main-640:grid-cols-2 main-1024:grid-cols-4 gap-4">
              <StatCard id="home-supplier-dues" label={t('home.supplier_dues')} value={<PriceDisplay amount={d.supplierDues} />} icon={<Truck size={20} aria-hidden="true" />} />
              <StatCard id="home-returns-month" label={t('home.returns_month')} value={<PriceDisplay amount={d.returns.amount} />}
                icon={<Undo2 size={20} aria-hidden="true" />} footer={t('home.returns_count', { count: d.returns.count })} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
