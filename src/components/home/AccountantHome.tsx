import React from 'react';
import { useTranslation } from 'react-i18next';
import { Truck, Undo2 } from 'lucide-react';
import Header from '../Header';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useDirection } from '../../lib/direction';
import { PriceDisplay } from '../PriceDisplay';
import { useAccountantData } from './useAccountantData';
import { HomeFailed } from './cards/HomeSection';
import { ReadingGrid } from '../readings/ReadingGrid';
import { ReadingSkeleton } from '../readings/ReadingSkeleton';
import { ReadingKpi } from '../readings/ReadingKpi';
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

  // Numbers first, then the lists (seen-readings-design-task.md, Q2), each group in its old order.
  return (
    <div className="space-y-6" dir={dir} data-testid="accountant-home">
      <Header tenantId={tenantId} title={t('home.accountant_title')} subtitle={t('home.accountant_subtitle')} />
      {q.isError ? <HomeFailed /> : !d ? <ReadingGrid kind="kpis"><ReadingSkeleton kind="kpi" /><ReadingSkeleton kind="kpi" /></ReadingGrid> : (
        <>
          {(can.tax || can.financial) && (
            <ReadingGrid kind="kpis">
              {can.tax && <VatDueCard vat={d.vat} />}
              {can.financial && (
                <>
                  <ReadingKpi id="home-supplier-dues" card="supplier_dues" title={t('home.supplier_dues')} value={<PriceDisplay amount={d.supplierDues} />} icon={<Truck aria-hidden="true" />} />
                  <ReadingKpi id="home-returns-month" card="returns" title={t('home.returns_month')} value={<PriceDisplay amount={d.returns.amount} />}
                    icon={<Undo2 aria-hidden="true" />} detail={t('home.returns_count', { count: d.returns.count })} />
                </>
              )}
            </ReadingGrid>
          )}
          <ReadingGrid kind="cards">
            {can.money && <MoneyByMethodCard today={d.today} month={d.month} />}
            {can.financial && <ShiftDifferencesCard shifts={d.shifts} />}
            {can.money && <DebtAgingCard aging={d.aging} />}
            {can.financial && <CommissionsCard commissions={d.commissions} />}
          </ReadingGrid>
        </>
      )}
    </div>
  );
}
