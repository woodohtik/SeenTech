import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Package, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { InventoryItem } from '../../../types';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingNumber } from '../../readings/ReadingNumber';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsInventoryTabProps {
  t: TFunction<"translation", undefined>;
  inventoryStats: { lowStockItems: InventoryItem[]; topItems: InventoryItem[]; };
}

export default function ReportsInventoryTab({ t, inventoryStats }: ReportsInventoryTabProps) {
  // The unit is stored as a key (meter, roll); say it in the shop's language.
  const unit = (u: string) => t(`inventory.units.${u}`, u);
  // seen-readings-design-task.md, phase 2: the low stock as rows with a red badge, the chart in a card.
  return (
    <ReadingGrid kind="cards">
      <ReadingCard title={t('reports.low_stock_alerts')} icon={<AlertTriangle aria-hidden="true" />} tone="danger"
        total={<ReadingBadge tone={inventoryStats.lowStockItems.length ? 'danger' : 'success'}>{t('reports.items_count', { n: inventoryStats.lowStockItems.length })}</ReadingBadge>}>
        {inventoryStats.lowStockItems.length === 0 ? <ReadingEmpty icon={<CheckCircle2 size={18} className="text-success" />}>{t('reports.stock_healthy')}</ReadingEmpty> : (
          <div className="max-h-[320px] overflow-y-auto pe-1">
            <ReadingRows rows={inventoryStats.lowStockItems.map((item) => ({
              key: item.id,
              label: item.name,
              meta: t('reports.min_threshold_value', { value: item.minThreshold, unit: unit(item.unit) }),
              value: <ReadingBadge tone="danger"><ReadingNumber>{`${item.quantity} ${unit(item.unit)}`}</ReadingNumber></ReadingBadge>,
            }))} />
          </div>
        )}
      </ReadingCard>

      <ReadingCard title={t('reports.most_available_items')} icon={<Package aria-hidden="true" />}>
        <div className="h-64 main-640:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={inventoryStats.topItems} layout="vertical" margin={{ left: 10, right: 10 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="currentColor" className="text-border" />
              <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" width={90} />
              <Tooltip 
                cursor={{ fill: 'var(--color-surface-muted)' }}
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
              />
              <Bar dataKey="quantity" fill="var(--brand)" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ReadingCard>
    </ReadingGrid>
  );
}
