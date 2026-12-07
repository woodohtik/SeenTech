import React from 'react';
import { useTranslation } from 'react-i18next';
import Header from '../Header';
import { QuickActions } from './QuickActions';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useDirection } from '../../lib/direction';
import { useWarehouseData } from './useWarehouseData';
import { HomeEmpty } from './cards/HomeSection';
import { AwaitingReceiptCard, FabricNeedCard, LastStockTakeCard, LowStockCard, PendingTransfersCard, RemnantsCard } from './cards/WarehouseCards';

/**
 * The warehouse keeper's «الرئيسية» (seen-reports-by-role-study.md, section
 * 3.7): what is short, what is waiting, what changed. No sales, no money in.
 * The stock parts need dashboard.inventory, the purchase orders
 * suppliers.manage, the transfers inventory.transfer.
 */
export function WarehouseHome({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const can = { stock: hasPermission('dashboard.inventory'), buy: hasPermission('suppliers.manage'), move: hasPermission('inventory.transfer') };
  const q = useWarehouseData(can.stock || can.buy || can.move ? tenantId : '');
  const d = q.data;

  return (
    <div className="space-y-6" dir={dir} data-testid="warehouse-home">
      <Header tenantId={tenantId} title={t('home.warehouse_title')} subtitle={t('home.warehouse_subtitle')} />
      <QuickActions tenantId={tenantId} set="warehouse" />
      {q.isError ? <HomeEmpty>{t('home.load_failed')}</HomeEmpty> : !d ? <HomeEmpty>{t('home.loading')}</HomeEmpty> : (
        <div className="grid grid-cols-1 main-1024:grid-cols-2 gap-4">
          {can.stock && <LowStockCard low={d.low} />}
          {can.stock && <FabricNeedCard fabric={d.fabric} />}
          {can.buy && <AwaitingReceiptCard awaiting={d.awaiting} />}
          {can.stock && <LastStockTakeCard stockTake={d.stockTake} />}
          {can.move && <PendingTransfersCard transfers={d.transfers} />}
          {can.stock && <RemnantsCard remnants={d.remnants} />}
        </div>
      )}
    </div>
  );
}
